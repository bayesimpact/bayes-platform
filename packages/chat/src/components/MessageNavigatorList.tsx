import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@bayes-platform/app-ui/components/command"
import { useMessageScrollerVisibility } from "@bayes-platform/app-ui/components/message-scroller"
import { Trans, useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { useState } from "react"
import { type NavigatorEntry, searchNavigatorEntries } from "../message-navigator"

export type MessageNavigatorListProps = {
  entries: NavigatorEntry[]
  onJump: (messageId: string) => void
}

/**
 * The list of the navigator: the person's messages, with a search on their text, and a mark on
 * the one the conversation shows. It reads what the scroller shows only while it is open.
 */
export function MessageNavigatorList({ entries, onJump }: MessageNavigatorListProps) {
  const { t } = useLingui()
  const { currentAnchorId } = useMessageScrollerVisibility()
  const [search, setSearch] = useState("")
  const shown = searchNavigatorEntries(entries, search)
  const title = t`Jump to a message`

  return (
    // The list filters itself: the search reads the text of a message, never its id.
    <Command shouldFilter={false} label={title}>
      <CommandInput placeholder={t`Search questions…`} value={search} onValueChange={setSearch} />
      <CommandList>
        {shown.length === 0 ? (
          <CommandEmpty>
            <Trans>No matching question</Trans>
          </CommandEmpty>
        ) : (
          <CommandGroup heading={title}>
            {shown.map((entry) => {
              const isCurrent = entry.id === currentAnchorId
              return (
                <CommandItem
                  key={entry.id}
                  // Two messages with the same words stay two rows.
                  value={entry.id}
                  data-checked={isCurrent}
                  aria-current={isCurrent ? "true" : undefined}
                  onSelect={() => onJump(entry.id)}
                  className={cn("cursor-pointer", isCurrent && "font-medium")}
                >
                  <span className="min-w-0 truncate">{entry.label}</span>
                </CommandItem>
              )
            })}
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  )
}
