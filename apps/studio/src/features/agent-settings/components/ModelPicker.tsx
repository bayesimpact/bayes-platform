import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@bayes-platform/app-ui/components/command"
import { Popover, PopoverContent, PopoverTrigger } from "@bayes-platform/app-ui/components/popover"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { CheckIcon, ChevronDownIcon } from "lucide-react"
import { useState } from "react"
import type { ModelOption, ModelTag } from "../model-choices"

export type ModelPickerProps = {
  id: string
  options: ModelOption[]
  /** The value of the agent's model, which the list marks. */
  value: string
  isDisabled: boolean
  onChange: (option: ModelOption) => void
}

const TAG_LABELS = {
  recommended: msg({ message: "Recommended", comment: "The model a new agent starts on" }),
  outsideEu: msg`Served outside the EU`,
  selfHosted: msg({
    message: "Self-hosted",
    comment: "A model that runs on a server of the operator",
  }),
} satisfies Record<ModelTag, MessageDescriptor>

/**
 * The model of an agent: a button that names it, and a list with a search, grouped by vendor,
 * then the models the workspace added. Each line says what matters to pick it: the recommended
 * one, where it is served, the day it retires.
 */
export function ModelPicker({ id, options, value, isDisabled, onChange }: ModelPickerProps) {
  const { t, i18n } = useLingui()
  const [isOpen, setIsOpen] = useState(false)
  const current = options.find((option) => option.value === value)
  const groups = [...new Set(options.map((option) => option.vendor))]
  const dayOf = (isoDay: string) =>
    // Midnight of the person's day: the bare day would parse as UTC, a day early west of it.
    new Intl.DateTimeFormat(i18n.locale, { dateStyle: "medium" }).format(
      new Date(`${isoDay}T00:00:00`),
    )
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            className="w-full justify-between font-normal"
            disabled={isDisabled}
          />
        }
      >
        <span className="truncate">{current?.label ?? value}</span>
        <ChevronDownIcon aria-hidden className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <Command label={t`Search a model`}>
          <CommandInput placeholder={t`Search a model…`} />
          <CommandList>
            <CommandEmpty>
              <Trans>No model matches this search.</Trans>
            </CommandEmpty>
            {groups.map((vendor) => (
              <CommandGroup
                key={vendor ?? "added"}
                heading={vendor ?? <Trans>Models your workspace added</Trans>}
              >
                {options
                  .filter((option) => option.vendor === vendor)
                  .map((option) => {
                    const retirementDay = option.retiresOn ? dayOf(option.retiresOn) : null
                    return (
                      <CommandItem
                        key={option.value}
                        value={option.value}
                        keywords={[option.label, vendor ?? ""]}
                        disabled={option.isDisabled}
                        onSelect={() => {
                          onChange(option)
                          setIsOpen(false)
                        }}
                      >
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="truncate">{option.label}</span>
                          {option.tags.length > 0 || retirementDay ? (
                            <span className="flex flex-wrap gap-1">
                              {option.tags.map((tag) => (
                                <Badge key={tag} variant="secondary">
                                  {i18n._(TAG_LABELS[tag])}
                                </Badge>
                              ))}
                              {retirementDay ? (
                                <Badge variant="outline">
                                  <Trans>Retires on {retirementDay}</Trans>
                                </Badge>
                              ) : null}
                            </span>
                          ) : null}
                        </span>
                        {option.value === value ? <CheckIcon aria-hidden /> : null}
                      </CommandItem>
                    )
                  })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
