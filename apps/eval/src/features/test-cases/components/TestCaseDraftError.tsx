import { Button } from "@bayes-platform/app-ui/components/button"
import { DialogFooter } from "@bayes-platform/app-ui/components/dialog"
import { Trans } from "@lingui/react/macro"
import { CircleAlertIcon } from "lucide-react"
import { ApiError } from "@/lib/api-client"

export type TestCaseDraftErrorProps = {
  error: Error
  onBack: () => void
  onRetry: () => void
  onClose: () => void
}

/**
 * A draft that failed. The API answers 422 for a reply that failed or was cut, which no other try
 * changes: the dialog then only closes. Any other failure can be tried again.
 */
export function TestCaseDraftError({ error, onBack, onRetry, onClose }: TestCaseDraftErrorProps) {
  const hasNoContent = error instanceof ApiError && error.status === 422
  return (
    <div className="flex flex-col gap-5">
      <div
        role="alert"
        className="flex items-start gap-3 rounded-lg border border-destructive/30 px-4 py-3 text-sm text-destructive"
      >
        <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        {hasNoContent ? (
          <p>
            <Trans>This answer has no content to save as a test case.</Trans>
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            <p className="font-medium">
              <Trans>The test case could not be drafted</Trans>
            </p>
            <p>
              <Trans>Try again, or go back and change your choices.</Trans>
            </p>
          </div>
        )}
      </div>
      <DialogFooter>
        {hasNoContent ? (
          <Button type="button" variant="outline" onClick={onClose}>
            <Trans>Close</Trans>
          </Button>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={onBack}>
              <Trans comment="Goes back to the step before, in a dialog">Back</Trans>
            </Button>
            <Button type="button" onClick={onRetry}>
              <Trans>Try again</Trans>
            </Button>
          </>
        )}
      </DialogFooter>
    </div>
  )
}
