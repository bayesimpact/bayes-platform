import { Trans } from "@lingui/react/macro"
import { isRunActive, type RunStatus } from "@/lib/run-status"

export type SeriesRunNoRecordProps = {
  /** Where the run stands: one still under way may answer the record later. */
  status: RunStatus
}

/** What a run of a series that has no result for a record says: not yet, or not asked. */
export function SeriesRunNoRecord({ status }: SeriesRunNoRecordProps) {
  return isRunActive(status) ? (
    <Trans comment="A run of a series, still under way, that has no answer for a record yet">
      Not answered yet
    </Trans>
  ) : (
    <Trans comment="A run of a series that has no record for a row">Not asked in this run</Trans>
  )
}
