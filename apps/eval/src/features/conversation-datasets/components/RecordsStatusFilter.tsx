import type { ConversationDatasetRecordOutputDto } from "@bayes-platform/eval-contracts"
import { useLingui } from "@lingui/react/macro"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import {
  countRecordsByStatus,
  RECORD_STATUS_LABELS,
  RECORD_STATUS_ORDER,
  type RecordStatus,
} from "@/lib/record-status"

export type RecordsStatusFilterProps = {
  /** The records the choice narrows, which it counts by status. */
  records: ConversationDatasetRecordOutputDto[]
  /** The status whose records show: none shows them all. */
  status: RecordStatus | null
  onChange: (status: RecordStatus | null) => void
}

/** Picks the status whose records show, or all of them, each with its number of records. */
export function RecordsStatusFilter({ records, status, onChange }: RecordsStatusFilterProps) {
  const { t, i18n } = useLingui()
  const counts = countRecordsByStatus(records)
  const totalCount = i18n.number(records.length)
  return (
    // Named for `useRecordFocus`, which gives the button the focus after the last record.
    <div data-records-status-filter>
      <ChoiceMenu<RecordStatus | "all">
        label={t({ message: "Status", comment: "The status of a dataset's records" })}
        value={status ?? "all"}
        options={[
          {
            value: "all",
            label: t({
              message: `All statuses (${totalCount})`,
              comment: "The choice that shows the records of every status, and how many they are",
            }),
          },
          ...RECORD_STATUS_ORDER.map((choice) => ({
            value: choice,
            label: `${i18n._(RECORD_STATUS_LABELS[choice])} (${i18n.number(counts[choice])})`,
          })),
        ]}
        onChange={(next) => onChange(next === "all" ? null : next)}
      />
    </div>
  )
}
