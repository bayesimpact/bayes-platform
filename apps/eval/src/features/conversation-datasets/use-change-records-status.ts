import type {
  ConversationDatasetParamsDto,
  ConversationDatasetRecordOutputDto,
} from "@bayes-platform/eval-contracts"
import { plural } from "@lingui/core/macro"
import { useLingui } from "@lingui/react/macro"
import { toast } from "sonner"
import { ApiError } from "@/lib/api-client"
import { RECORD_STATUS_LABELS, type RecordStatus } from "@/lib/record-status"
import { useSetConversationDatasetRecordsStatus } from "./api/mutations"

/**
 * Sets the status of records of a dataset, and says how it went. For the section of the records,
 * which stays on the page: a record's own row may leave the table with its old status.
 */
export function useChangeRecordsStatus(dataset: ConversationDatasetParamsDto) {
  const { t, i18n } = useLingui()
  const { mutate, isPending } = useSetConversationDatasetRecordsStatus(dataset)
  const changeStatus = (
    records: ConversationDatasetRecordOutputDto[],
    status: RecordStatus,
    onChanged?: () => void,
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
          onChanged?.()
        },
        onError: (error) =>
          toast.error(
            // A colleague changed a text meanwhile, which the table now shows.
            error instanceof ApiError && error.status === 409
              ? t`A record changed since you read it, so no status changed. Read the records again, then set their status.`
              : t`The status could not be changed. Try again.`,
          ),
      },
    )
  return { changeStatus, isPending }
}
