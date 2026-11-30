import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import type { ReactNode } from "react"

export type TabLoadStateProps = {
  isPending: boolean
  /** What the tab says when its data could not load. */
  failure: ReactNode
}

/** What a tab shows while its own data loads, and when it could not. */
export function TabLoadState({ isPending, failure }: TabLoadStateProps) {
  return isPending ? (
    <div aria-busy="true" className="flex flex-col gap-3">
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-40" />
    </div>
  ) : (
    <p role="alert" className="text-sm text-muted-foreground">
      {failure}
    </p>
  )
}
