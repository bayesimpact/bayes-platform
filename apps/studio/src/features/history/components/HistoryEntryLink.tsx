import { SidebarMenuButton } from "@bayes-platform/app-ui/components/sidebar"
import { useLingui } from "@lingui/react/macro"
import { Link } from "@tanstack/react-router"
import { CircleAlertIcon, LoaderCircleIcon } from "lucide-react"
import { entryLinkOptions } from "../entry-link"
import type { HistoryAgent, HistoryEntry, HistoryEntryState } from "../history-entries"

export type HistoryEntryLinkProps = {
  agent: HistoryAgent
  entry: HistoryEntry
  /** The entry's name, as `entryTitleOf` gives it. */
  title: string
}

const className = "data-[status=active]:bg-sidebar-accent data-[status=active]:font-medium"

/** One line of the history, which opens the page of its session. */
export function HistoryEntryLink({ agent, entry, title }: HistoryEntryLinkProps) {
  return (
    <SidebarMenuButton className={className} render={<Link {...entryLinkOptions(agent, entry)} />}>
      <span className="truncate">{title}</span>
      {entry.kind === "conversation" ? null : <RunStateMark state={entry.state} />}
    </SidebarMenuButton>
  )
}

type RunStateMarkProps = {
  state: HistoryEntryState
}

/** The mark of an extraction in the history: while it runs and once it failed, none once done. */
function RunStateMark({ state }: RunStateMarkProps) {
  const { t } = useLingui()
  if (state === "done") return null
  return state === "pending" ? (
    <span
      role="img"
      aria-label={t({ message: "In progress", comment: "A run going on" })}
      className="ml-auto flex"
    >
      <LoaderCircleIcon
        aria-hidden
        className="size-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none"
      />
    </span>
  ) : (
    <span
      role="img"
      aria-label={t({ message: "Failed", comment: "A run that ended with an error" })}
      className="ml-auto flex"
    >
      <CircleAlertIcon aria-hidden className="size-4 shrink-0 text-destructive" />
    </span>
  )
}
