import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import type { ReviewedSessionOutputDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { ReviewedSession } from "./ReviewedSession"

export type ReviewPanelProps = {
  /** The session the person opened, once the API answered. */
  session: ReviewedSessionOutputDto | undefined
  /** Whether a session is on its way. */
  isOpening: boolean
  /** Whether the session the person asked for could not be opened. */
  hasFailed: boolean
}

/**
 * The panel beside the form and the list: the session opened from either, with its own scroll,
 * so the list stays in view while the person reads. It shows what the page opened, and reads
 * nothing itself.
 */
export function ReviewPanel({ session, isOpening, hasFailed }: ReviewPanelProps) {
  return (
    <aside className="w-full shrink-0 rounded-lg border xl:w-md">
      <div className="max-h-[70vh] overflow-y-auto p-4">
        {session ? (
          <ReviewedSession session={session} />
        ) : isOpening ? (
          <div aria-busy="true" className="flex flex-col gap-3">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : hasFailed ? (
          <p role="alert" className="text-sm text-destructive">
            <Trans>No session of this agent has this session id.</Trans>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground italic">
            <Trans>Paste a session id or pick one from the list to read it.</Trans>
          </p>
        )}
      </div>
    </aside>
  )
}
