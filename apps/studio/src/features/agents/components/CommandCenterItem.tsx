import { CommandItem, CommandShortcut } from "@bayes-platform/app-ui/components/command"
import { Trans } from "@lingui/react/macro"
import { cn } from "cn"
import { ArrowRightIcon } from "lucide-react"
import type { ReactNode } from "react"

export type CommandCenterItemProps = {
  /** What tells the line from the others, which a search never matches. */
  value: string
  icon: ReactNode
  name: string
  /** What the line adds after the name, such as the project of a recent agent. */
  detail?: string
  /** The names a search matches: the agent's, and where it is. */
  keywords: string[]
  /** Whether its pages show: it takes the color of the sidebar's active link. */
  isCurrent: boolean
  onSelect: () => void
}

/** A line of the command center, an agent with the icon of its type or a project, with its mark when current. */
export function CommandCenterItem({
  value,
  icon,
  name,
  detail,
  keywords,
  isCurrent,
  onSelect,
}: CommandCenterItemProps) {
  return (
    <CommandItem
      value={value}
      keywords={keywords}
      onSelect={onSelect}
      className={cn(
        "gap-3 px-3 py-2.5",
        isCurrent &&
          "text-primary *:[svg]:text-primary data-selected:text-primary data-selected:*:[svg]:text-primary",
      )}
    >
      {icon}
      <span className="min-w-0 truncate font-medium">{name}</span>
      {detail ? <span className="min-w-0 truncate text-muted-foreground">{detail}</span> : null}
      <CommandShortcut className="flex items-center gap-2 tracking-normal">
        {isCurrent ? (
          <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
            <Trans comment="Marks the agent whose pages show, in the list that switches agent">
              Current
            </Trans>
          </span>
        ) : null}
        <ArrowRightIcon
          aria-hidden
          className="opacity-0 group-data-selected/command-item:opacity-100"
        />
      </CommandShortcut>
    </CommandItem>
  )
}
