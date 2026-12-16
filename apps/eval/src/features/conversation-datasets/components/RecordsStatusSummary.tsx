import { Progress } from "@bayes-platform/app-ui/components/progress"
import type { ConversationDatasetRecordOutputDto } from "@bayes-platform/eval-contracts"
import { Plural, useLingui } from "@lingui/react/macro"
import { countRecordsByStatus } from "@/lib/record-status"

export type RecordsStatusSummaryProps = {
  /** The records counted: those of the dataset, or of the subset that shows. One at least. */
  records: ConversationDatasetRecordOutputDto[]
}

/** How much of the records is validated: a bar, then how many have each status. */
export function RecordsStatusSummary({ records }: RecordsStatusSummaryProps) {
  const { t, i18n } = useLingui()
  const {
    validated: validatedRecordCount,
    needs_changes: needsChangesCount,
    draft: draftCount,
  } = countRecordsByStatus(records)
  const validatedCount = i18n.number(validatedRecordCount)
  const totalCount = i18n.number(records.length)
  return (
    <div className="flex w-full max-w-sm flex-col gap-1.5">
      <Progress
        value={validatedRecordCount}
        max={records.length}
        aria-label={t`Validated records`}
        getAriaValueText={() =>
          t({
            message: `${validatedCount} of ${totalCount}`,
            comment: "For screen readers: the validated records among all the records",
          })
        }
        // The bar grows in the green of the badge of a validated record.
        className="[&_[data-slot=progress-indicator]]:bg-green-600 dark:[&_[data-slot=progress-indicator]]:bg-green-500 [&_[data-slot=progress-track]]:h-1.5"
      />
      <ul
        aria-label={t`Records by status`}
        className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground"
      >
        <li className="font-medium text-foreground">
          <Plural value={validatedRecordCount} one="# validated" other="# validated" />
        </li>
        {needsChangesCount > 0 ? (
          <li>
            <Plural value={needsChangesCount} one="# needs changes" other="# need changes" />
          </li>
        ) : null}
        {draftCount > 0 ? (
          <li>
            <Plural value={draftCount} one="# draft" other="# drafts" />
          </li>
        ) : null}
      </ul>
    </div>
  )
}
