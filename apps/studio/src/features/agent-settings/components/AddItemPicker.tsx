import { Button } from "@bayes-platform/app-ui/components/button"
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
import { Trans } from "@lingui/react/macro"
import { PlusIcon } from "lucide-react"
import { type ReactNode, useState } from "react"

export type AddItemPickerProps = {
  /** The text of the button that opens the list. */
  label: ReactNode
  searchPlaceholder: string
  /** What the list says when nothing matches the search. */
  emptyText: ReactNode
  /** What can still be added: what is attached already is left out. */
  items: { id: string; label: string }[]
  isDisabled: boolean
  onAdd: (id: string) => void
  /**
   * Creates an item named as the search and attaches it. Offered while the search names no
   * item of the list and `canCreate` takes the name.
   */
  onCreate?: (name: string) => void
  canCreate?: (name: string) => boolean
}

/**
 * A button that adds one item of a list to a setting, as the Studio of apps/web attaches a tag
 * or a library: a list with a search, which closes once the person picked.
 */
export function AddItemPicker({
  label,
  searchPlaceholder,
  emptyText,
  items,
  isDisabled,
  onAdd,
  onCreate,
  canCreate = () => true,
}: AddItemPickerProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState("")
  const name = search.trim()
  const shown = items.filter((item) => item.label.toLowerCase().includes(search.toLowerCase()))
  const hasExactMatch = items.some((item) => item.label.toLowerCase() === search.toLowerCase())
  const isCreateOffered =
    onCreate !== undefined && name.length > 0 && !hasExactMatch && canCreate(name)

  const close = () => {
    setIsOpen(false)
    setSearch("")
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        render={<Button type="button" variant="outline" size="sm" disabled={isDisabled} />}
      >
        <PlusIcon aria-hidden />
        {label}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-0">
        <Command shouldFilter={false} label={searchPlaceholder}>
          <CommandInput placeholder={searchPlaceholder} value={search} onValueChange={setSearch} />
          <CommandList>
            {shown.length === 0 && !isCreateOffered ? (
              <CommandEmpty>{emptyText}</CommandEmpty>
            ) : null}
            {shown.length > 0 ? (
              <CommandGroup>
                {shown.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={item.id}
                    onSelect={() => {
                      onAdd(item.id)
                      close()
                    }}
                  >
                    {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {isCreateOffered ? (
              <>
                {shown.length > 0 ? <CommandSeparator /> : null}
                <CommandGroup>
                  <CommandItem
                    value={`create-${name}`}
                    onSelect={() => {
                      onCreate?.(name)
                      close()
                    }}
                  >
                    <PlusIcon aria-hidden />
                    <Trans comment="Creates the item the person searched for and adds it">
                      Add
                    </Trans>
                  </CommandItem>
                </CommandGroup>
              </>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
