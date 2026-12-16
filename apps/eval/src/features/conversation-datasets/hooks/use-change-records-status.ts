import type {
  ConversationDatasetParamsDto,
  ConversationDatasetRecordOutputDto,
} from "@bayes-platform/eval-contracts"
import { plural } from "@lingui/core/macro"
import { useLingui } from "@lingui/react/macro"
import { toast } from "sonner"
import { ApiError } from "@/lib/api-client"
import { RECORD_STATUS_LABELS, type RecordStatus } from "@/lib/record-status"
import {
  SomeRecordsStatusChangedError,
  useSetConversationDatasetRecordsStatus,
} from "../api/mutations"

/**
 * Sets the status of records of a dataset, and says how it went. For the section of the records,
 * which stays on the page: a record's own row may leave the table with its old status. `onRelease`
 * lets the records picked go: once they changed, and when a person has to read them again first.
 */
export function useChangeRecordsStatus(dataset: ConversationDatasetParamsDto) {
  const { t, i18n } = useLingui()
  const { mutate, isPending } = useSetConversationDatasetRecordsStatus(dataset)
  const changeStatus = (
    records: ConversationDatasetRecordOutputDto[],
    status: RecordStatus,
    onRelease?: () => void,
  ) =>
    mutate(
      { records, status },
      {
        onSuccess: () => {
          const count = records.length
          const statusLabel = i18n._(RECORD_STATUS_LABELS[status])
          toast.success(
            t({
              message: plural(count, {
                one: `# record is now “${statusLabel}”.`,
                other: `# records are now “${statusLabel}”.`,
              }),
              comment: "{statusLabel} is the new status of the records, such as Validated",
            }),
          )
          onRelease?.()
        },
        onError: (error) => {
          if (error instanceof SomeRecordsStatusChangedError) {
            toast.error(
              t`Only some of the statuses changed. Read the records again, then set the status of the others.`,
            )
            onRelease?.()
            return
          }
          // A colleague changed a text meanwhile, which the table now shows.
          if (error instanceof ApiError && error.status === 409) {
            toast.error(
              t`A record changed since you read it, so no status changed. Read the records again, then set their status.`,
            )
            onRelease?.()
            return
          }
          toast.error(t`The status could not be changed. Try again.`)
        },
      },
    )
  return { changeStatus, isPending }
}
