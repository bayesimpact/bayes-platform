import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@bayes-platform/app-ui/components/command"
import { Popover, PopoverContent, PopoverTrigger } from "@bayes-platform/app-ui/components/popover"
import { useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { CheckIcon, ChevronDownIcon } from "lucide-react"
import { useState } from "react"
import { filterModelOptions, type ModelOption } from "../model-choices"
import { ModelLine } from "./ModelLine"
import { ModelTagBadge } from "./ModelTagBadge"
import { ModelVendorMark } from "./ModelVendorMark"

export type ModelPickerProps = {
  id: string
  /** In display order: a group starts where its first line is. */
  options: ModelOption[]
  /** The value of the agent's model, which the list marks. */
  value: string
  /** Who runs the self-hosted models, for their badge, when the platform says. */
  selfHostedBy: string | null
  isDisabled: boolean
  onChange: (option: ModelOption) => void
}

/**
 * The model of an agent, as the Studio of apps/web picks it: a button that shows its readable
 * name over its technical id, and a list with a search, grouped by vendor, then the models the
 * workspace added on servers of its own. Each line says what matters to pick it: the recommended
 * one, where it is served, its reasoning, its retirement. A server's address is never shown here.
 */
export function ModelPicker({
  id,
  options,
  value,
  selfHostedBy,
  isDisabled,
  onChange,
}: ModelPickerProps) {
  const { t } = useLingui()
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState("")
  const addedModelsHeading = t`Models of this workspace`
  const headingOf = (option: ModelOption) => option.vendor ?? addedModelsHeading
  const shown = filterModelOptions(options, search, addedModelsHeading)
  const headings = [...new Set(shown.map(headingOf))]
  const selected = options.find((option) => option.value === value)

  const handleOpenChange = (isNextOpen: boolean) => {
    setIsOpen(isNextOpen)
    if (!isNextOpen) setSearch("")
  }

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        id={id}
        disabled={isDisabled}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-3 py-2.5 text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30",
          !selected && "text-muted-foreground",
        )}
      >
        {selected ? (
          <span className="flex min-w-0 items-center gap-2 text-left">
            <ModelVendorMark heading={headingOf(selected)} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{selected.name}</span>
              <span className="truncate text-xs text-muted-foreground">{selected.modelId}</span>
            </span>
            {selected.tags.includes("priority") ? (
              <ModelTagBadge tag="priority" selfHostedBy={selfHostedBy} />
            ) : null}
          </span>
        ) : (
          <span>{t`Select model`}</span>
        )}
        <ChevronDownIcon aria-hidden className="size-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-80 p-0 sm:min-w-md">
        {/* The list filters itself: on the name, the id and the heading, without the accents. */}
        <Command shouldFilter={false} label={t`Search a model`}>
          <CommandInput placeholder={t`Search a model`} value={search} onValueChange={setSearch} />
          <CommandList className="max-h-96">
            <CommandEmpty>{t`No model found`}</CommandEmpty>
            {headings.map((heading, index) => (
              <div key={heading}>
                {index > 0 ? <CommandSeparator /> : null}
                <CommandGroup
                  heading={
                    <span className="flex items-center gap-2">
                      <ModelVendorMark heading={heading} />
                      {heading}
                    </span>
                  }
                >
                  {shown
                    .filter((option) => headingOf(option) === heading)
                    .map((option) => (
                      <CommandItem
                        key={option.value}
                        value={option.value}
                        disabled={option.isDisabled}
                        className="py-2"
                        onSelect={() => {
                          if (option.value !== value) onChange(option)
                          handleOpenChange(false)
                        }}
                      >
                        <ModelLine option={option} selfHostedBy={selfHostedBy} />
                        <CheckIcon
                          aria-hidden
                          className={cn(
                            "size-4 shrink-0",
                            option.value === value ? "opacity-100" : "opacity-0",
                          )}
                        />
                      </CommandItem>
                    ))}
                </CommandGroup>
              </div>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
