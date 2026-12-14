import { Button } from "@bayes-platform/app-ui/components/button"
import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import { Trans } from "@lingui/react/macro"
import type { ReactNode } from "react"

export type TabLoadStateProps = {
  isPending: boolean
  /** What the tab says when its data could not load. */
  failure: ReactNode
  /** Reads the data again, after a failure. */
  onRetry: () => void
}

/** What a tab shows while its own data loads, and when it could not, with a retry. */
export function TabLoadState({ isPending, failure, onRetry }: TabLoadStateProps) {
  return isPending ? (
    <div aria-busy="true" className="flex flex-col gap-3">
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-40" />
    </div>
  ) : (
    <div role="alert" className="flex flex-col items-start gap-2 text-sm">
      <p className="text-muted-foreground">{failure}</p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        <Trans>Try again</Trans>
      </Button>
    </div>
  )
}
