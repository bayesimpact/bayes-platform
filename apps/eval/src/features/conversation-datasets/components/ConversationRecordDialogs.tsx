import type {
  ConversationDatasetParamsDto,
  ConversationDatasetRecordOutputDto,
  ConversationDatasetSubsetOutputDto,
} from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import {
  useCreateConversationDatasetRecord,
  useCreateConversationDatasetRecords,
  useDeleteConversationDatasetRecord,
  useUpdateConversationDatasetRecord,
} from "../api/mutations"
import { BulkRecordsDialog } from "./BulkRecordsDialog"
import { RecordDialog } from "./RecordDialog"

/** What a person does to the records through a dialog. */
export type RecordAction =
  | { kind: "add" }
  | { kind: "bulk" }
  | { kind: "edit"; record: ConversationDatasetRecordOutputDto }
  | { kind: "delete"; record: ConversationDatasetRecordOutputDto }

export type ConversationRecordDialogsProps = {
  dataset: ConversationDatasetParamsDto
  subsets: ConversationDatasetSubsetOutputDto[]
  /** The subset whose records show, which a new record goes to by default: none for the dataset. */
  subsetId: string | null
  action: RecordAction | null
  /** Where the focus goes once the dialog of one record closes: the record may be gone. */
  focusTarget: () => HTMLElement | null
  /** Once records are added, which are drafts. */
  onAdded: () => void
  onClose: () => void
}

/** The dialogs that add, change and delete the records of a dataset. */
export function ConversationRecordDialogs({
  dataset,
  subsets,
  subsetId,
  action,
  focusTarget,
  onAdded,
  onClose,
}: ConversationRecordDialogsProps) {
  const { t } = useLingui()
  const createRecord = useCreateConversationDatasetRecord(dataset)
  const createRecords = useCreateConversationDatasetRecords(dataset)
  const updateRecord = useUpdateConversationDatasetRecord(dataset)
  const deleteRecord = useDeleteConversationDatasetRecord(dataset)
  return (
    <>
      {action?.kind === "add" ? (
        <RecordDialog
          title={<Trans>Add a record</Trans>}
          submitLabel={<Trans>Add the record</Trans>}
          defaultValues={{ input: "", expectedOutput: "", subsetId }}
          subsets={subsets}
          isPending={createRecord.isPending}
          onClose={onClose}
          onSubmit={(record) =>
            createRecord.mutate(record, {
              onSuccess: () => {
                toast.success(t`The record was added.`)
                onAdded()
                onClose()
              },
              onError: () => toast.error(t`The record could not be added. Try again.`),
            })
          }
        />
      ) : null}
      {action?.kind === "edit" ? (
        <RecordDialog
          title={<Trans>Edit the record</Trans>}
          status={action.record.status}
          finalFocus={focusTarget}
          submitLabel={<Trans>Save</Trans>}
          defaultValues={{
            input: action.record.input,
            expectedOutput: action.record.expectedOutput,
            subsetId: action.record.subsetId,
          }}
          subsets={subsets}
          isPending={updateRecord.isPending}
          onClose={onClose}
          onSubmit={(record) =>
            updateRecord.mutate(
              { recordId: action.record.id, ...record },
              {
                onSuccess: () => {
                  toast.success(t`The record was saved.`)
                  onClose()
                },
                onError: () => toast.error(t`The record could not be saved. Try again.`),
              },
            )
          }
        />
      ) : null}
      {action?.kind === "bulk" ? (
        <BulkRecordsDialog
          subsets={subsets}
          defaultSubsetId={subsetId}
          isPending={createRecords.isPending}
          onClose={onClose}
          onSubmit={(body) =>
            createRecords.mutate(body, {
              onSuccess: () => {
                toast.success(t`The records were added.`)
                onAdded()
                onClose()
              },
              onError: () => toast.error(t`The records could not be added. Try again.`),
            })
          }
        />
      ) : null}
      <ConfirmDialog
        isOpen={action?.kind === "delete"}
        onOpenChange={(isOpen) => {
          if (!isOpen) onClose()
        }}
        title={<Trans>Delete this record?</Trans>}
        description={<Trans>The record leaves the dataset for good.</Trans>}
        confirmLabel={<Trans>Delete</Trans>}
        isDestructive
        finalFocus={focusTarget}
        isPending={deleteRecord.isPending}
        onConfirm={() => {
          if (action?.kind !== "delete") return
          deleteRecord.mutate(action.record.id, {
            onSuccess: () => {
              toast.success(t`The record was deleted.`)
              onClose()
            },
            onError: () => toast.error(t`The record could not be deleted. Try again.`),
          })
        }}
      />
    </>
  )
}
