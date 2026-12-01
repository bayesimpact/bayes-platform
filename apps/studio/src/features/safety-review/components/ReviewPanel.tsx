import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { reviewedSessionQueryOptions } from "../api/queries"
import { ReviewedSession } from "./ReviewedSession"

export type ReviewPanelProps = {
  agent: AgentParamsDto
  /** The session to read, or `undefined` while none is picked. */
  agentSessionId: string | undefined
}

/**
 * The panel beside the form and the list: the session opened from either, with its own scroll,
 * so the list stays in view while the person reads.
 */
export function ReviewPanel({ agent, agentSessionId }: ReviewPanelProps) {
  // useQuery: a conditional query, sent once a session is picked, with its own loading and
  // failure in the panel.
  const session = useQuery({
    ...reviewedSessionQueryOptions(agent, agentSessionId ?? ""),
    enabled: agentSessionId !== undefined,
  })
  return (
    <aside className="w-full shrink-0 rounded-lg border xl:w-md">
      <div className="max-h-[70vh] overflow-y-auto p-4">
        {agentSessionId === undefined ? (
          <p className="text-sm text-muted-foreground italic">
            <Trans>Paste a session id or pick one from the list to read it.</Trans>
          </p>
        ) : session.data ? (
          <ReviewedSession session={session.data} />
        ) : session.isPending ? (
          <div aria-busy="true" className="flex flex-col gap-3">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : (
          <p role="alert" className="text-sm text-destructive">
            <Trans>No session of this agent has this session id.</Trans>
          </p>
        )}
      </div>
    </aside>
  )
}
