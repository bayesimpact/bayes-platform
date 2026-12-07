import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import type {
  ConversationDatasetParamsDto,
  ConversationDatasetSubsetOutputDto,
} from "@bayes-platform/eval-contracts"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { EllipsisIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { DatasetNameDialog } from "@/components/shared/DatasetNameDialog"
import { subsetChoiceLabelOf } from "@/lib/dataset-subsets"
import {
  useCreateConversationDatasetSubset,
  useDeleteConversationDatasetSubset,
  useRenameConversationDatasetSubset,
} from "../api/mutations"

/** The value of the menu's choice of every record, which no subset id can be. */
const ALL_RECORDS = "all"

/** What a person does to the subsets through a dialog. */
type SubsetAction =
  | { kind: "create" }
  | { kind: "rename"; subset: ConversationDatasetSubsetOutputDto }
  | { kind: "delete"; subset: ConversationDatasetSubsetOutputDto }

export type SubsetsBarProps = {
  dataset: ConversationDatasetParamsDto
  /** The dataset's records, all of them, those of its subsets included. */
  recordCount: number
  subsets: ConversationDatasetSubsetOutputDto[]
  /** The subset whose records show, or none for all the records. */
  subset: ConversationDatasetSubsetOutputDto | null
  onSubsetChange: (subsetId: string | null) => void
  /** Whether the person creates and renames subsets. */
  canEdit: boolean
  /** Whether the person deletes subsets, with their records and their runs. */
  canDelete: boolean
}

/**
 * The subsets of a dataset above its records: which one shows, or all the records, and the ways to
 * create, rename and delete one.
 */
export function SubsetsBar({
  dataset,
  recordCount,
  subsets,
  subset,
  onSubsetChange,
  canEdit,
  canDelete,
}: SubsetsBarProps) {
  const { t, i18n } = useLingui()
  const [action, setAction] = useState<SubsetAction | null>(null)
  const close = () => setAction(null)
  const createSubset = useCreateConversationDatasetSubset(dataset)
  const renameSubset = useRenameConversationDatasetSubset(dataset)
  const deleteSubset = useDeleteConversationDatasetSubset(dataset)
  const formattedCount = i18n.number(recordCount)
  const allRecordsLabel = t({
    message: `All records (${formattedCount})`,
    comment: "The choice that shows every record of a dataset, with their number",
  })
  const options = [
    { value: ALL_RECORDS, label: allRecordsLabel },
    ...subsets.map((choice) => ({
      value: choice.id,
      label: subsetChoiceLabelOf(choice, (value) => i18n.number(value)),
    })),
  ]
  const deletedName = action?.kind === "delete" ? action.subset.name : ""
  const deletedCount = action?.kind === "delete" ? action.subset.recordCount : 0
  return (
    <div className="flex flex-wrap items-center gap-2">
      {subsets.length > 0 ? (
        <ChoiceMenu
          label={t({ message: "Subset", comment: "Which subset of a dataset shows its records" })}
          value={subset?.id ?? ALL_RECORDS}
          options={options}
          className="max-w-72"
          onChange={(value) => onSubsetChange(value === ALL_RECORDS ? null : value)}
        />
      ) : null}
      {subset && (canEdit || canDelete) ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon-sm" aria-label={t`More actions on the subset`} />
            }
          >
            <EllipsisIcon aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {canEdit ? (
              <DropdownMenuItem onClick={() => setAction({ kind: "rename", subset })}>
                <PencilIcon aria-hidden />
                <Trans comment="Renames a subset of a dataset">Rename</Trans>
              </DropdownMenuItem>
            ) : null}
            {canDelete ? (
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setAction({ kind: "delete", subset })}
              >
                <Trash2Icon aria-hidden />
                <Trans comment="Deletes a subset of a dataset">Delete</Trans>
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {canEdit ? (
        <Button variant="ghost" size="sm" onClick={() => setAction({ kind: "create" })}>
          <PlusIcon data-icon="inline-start" aria-hidden />
          <Trans comment="Opens the dialog that creates a subset of a dataset">New subset</Trans>
        </Button>
      ) : null}
      {action?.kind === "create" ? (
        <DatasetNameDialog
          kind="subset"
          title={<Trans>New subset</Trans>}
          description={
            <Trans>
              A subset groups some records of the dataset, such as one topic, so an evaluation can
              ask them alone.
            </Trans>
          }
          submitLabel={<Trans comment="Creates a subset of a dataset">Create</Trans>}
          defaultName=""
          isPending={createSubset.isPending}
          onClose={close}
          onSubmit={(name) =>
            createSubset.mutate(
              { name },
              {
                onSuccess: (created) => {
                  toast.success(t`The subset was created.`)
                  close()
                  // The new subset shows, ready for its records.
                  onSubsetChange(created.id)
                },
                onError: () => toast.error(t`The subset could not be created. Try again.`),
              },
            )
          }
        />
      ) : null}
      {action?.kind === "rename" ? (
        <DatasetNameDialog
          kind="subset"
          title={<Trans>Rename the subset</Trans>}
          description={<Trans>Its records and its runs stay as they are.</Trans>}
          submitLabel={<Trans>Save</Trans>}
          defaultName={action.subset.name}
          isPending={renameSubset.isPending}
          onClose={close}
          onSubmit={(name) =>
            renameSubset.mutate(
              { subsetId: action.subset.id, name },
              {
                onSuccess: () => {
                  toast.success(t`The subset was renamed.`)
                  close()
                },
                onError: () => toast.error(t`The subset could not be renamed. Try again.`),
              },
            )
          }
        />
      ) : null}
      <ConfirmDialog
        isOpen={action?.kind === "delete"}
        onOpenChange={(isOpen) => {
          if (!isOpen) close()
        }}
        title={<Trans>Delete the subset {deletedName}?</Trans>}
        description={
          <Plural
            value={deletedCount}
            _0="It holds no record. The runs that asked it are deleted too."
            one="Its # record leaves the dataset for good, and the runs that asked it are deleted too."
            other="Its # records leave the dataset for good, and the runs that asked it are deleted too."
          />
        }
        confirmLabel={<Trans>Delete</Trans>}
        isDestructive
        isPending={deleteSubset.isPending}
        onConfirm={() => {
          if (action?.kind !== "delete") return
          deleteSubset.mutate(action.subset.id, {
            onSuccess: () => {
              toast.success(t`The subset was deleted.`)
              close()
              onSubsetChange(null)
            },
            onError: () => toast.error(t`The subset could not be deleted. Try again.`),
          })
        }}
      />
    </div>
  )
}
