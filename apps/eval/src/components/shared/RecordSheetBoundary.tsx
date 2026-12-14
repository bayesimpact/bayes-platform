import { Button } from "@bayes-platform/app-ui/components/button"
import { Trans } from "@lingui/react/macro"
import { useQueryErrorResetBoundary } from "@tanstack/react-query"
import { CatchBoundary, type ErrorComponentProps } from "@tanstack/react-router"
import { type ReactNode, Suspense } from "react"

export type RecordSheetBoundaryProps = {
  /** The record the sheet reads: another one starts afresh after a failure. */
  resetKey: string
  /** What shows while the record loads. */
  fallback: ReactNode
  children: ReactNode
}

/**
 * The body of a sheet that reads its record on its own: it waits with its own skeleton, and a
 * failure stays in the sheet, with a retry, so the page behind it keeps showing.
 */
export function RecordSheetBoundary({ resetKey, fallback, children }: RecordSheetBoundaryProps) {
  return (
    <CatchBoundary getResetKey={() => resetKey} errorComponent={RecordSheetError}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </CatchBoundary>
  )
}

function RecordSheetError({ reset }: ErrorComponentProps) {
  const queryErrorResetBoundary = useQueryErrorResetBoundary()
  const handleRetry = () => {
    queryErrorResetBoundary.reset()
    reset()
  }
  return (
    <div role="alert" className="flex flex-col items-start gap-2 p-4 text-sm">
      <p className="text-muted-foreground">
        <Trans>This record could not load.</Trans>
      </p>
      <Button variant="outline" size="sm" onClick={handleRetry}>
        <Trans>Try again</Trans>
      </Button>
    </div>
  )
}
