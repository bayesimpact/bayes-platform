import { Button } from "@bayes-platform/app-ui/components/button"
import { ButtonGroup } from "@bayes-platform/app-ui/components/button-group"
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
import { Trans, useLingui } from "@lingui/react/macro"
import { EllipsisIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import { DatasetNameDialog } from "@/components/shared/DatasetNameDialog"
import { isSubsetNameTaken, NO_SUBSET, subsetChoiceLabelOf } from "@/lib/dataset-subsets"
import {
  useCreateConversationDatasetSubset,
  useRenameConversationDatasetSubset,
} from "../api/mutations"
import { DeleteSubsetDialog } from "./DeleteSubsetDialog"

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
  /** The dataset's records in no subset. */
  noSubsetRecordCount: number
  subsets: ConversationDatasetSubsetOutputDto[]
  /** The subset whose records show, or none for all the records or those of no subset. */
  subset: ConversationDatasetSubsetOutputDto | null
  /** Whether the records of no subset show. */
  isNoSubsetShown: boolean
  /** Another subset to show, `NO_SUBSET` for the records of none, or none for all the records. */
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
  noSubsetRecordCount,
  subsets,
  subset,
  isNoSubsetShown,
  onSubsetChange,
  canEdit,
  canDelete,
}: SubsetsBarProps) {
  const { t, i18n } = useLingui()
  const [action, setAction] = useState<SubsetAction | null>(null)
  const close = () => setAction(null)
  const createSubset = useCreateConversationDatasetSubset(dataset)
  const renameSubset = useRenameConversationDatasetSubset(dataset)
  const formattedCount = i18n.number(recordCount)
  const allRecordsLabel = t({
    message: `All records (${formattedCount})`,
    comment: "The choice that shows every record of a dataset, with their number",
  })
  const formattedNoSubsetCount = i18n.number(noSubsetRecordCount)
  const noSubsetLabel = t({
    message: `Not in a subset (${formattedNoSubsetCount})`,
    comment: "The choice that shows the records of a dataset in no subset, with their number",
  })
  const options = [
    { value: ALL_RECORDS, label: allRecordsLabel },
    { value: NO_SUBSET, label: noSubsetLabel },
    ...subsets.map((choice) => ({
      value: choice.id,
      label: subsetChoiceLabelOf(choice, (value) => i18n.number(value)),
    })),
  ]
  return (
    <div className="flex flex-wrap items-center gap-2">
      {subsets.length > 0 ? (
        // The subset's menu sits against the choice of the subset it acts on.
        <ButtonGroup>
          <ChoiceMenu
            label={t({ message: "Subset", comment: "Which subset of a dataset shows its records" })}
            value={subset?.id ?? (isNoSubsetShown ? NO_SUBSET : ALL_RECORDS)}
            options={options}
            className="max-w-72"
            footer={
              canEdit ? (
                <DropdownMenuItem onClick={() => setAction({ kind: "create" })}>
                  <PlusIcon aria-hidden />
                  <Trans comment="Opens the dialog that creates a subset of a dataset">
                    New subset
                  </Trans>
                </DropdownMenuItem>
              ) : null
            }
            onChange={(value) => onSubsetChange(value === ALL_RECORDS ? null : value)}
          />
          {subset && (canEdit || canDelete) ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={t`More actions on the subset`}
                  />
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
        </ButtonGroup>
      ) : null}
      {/* The first subset has no menu to sit in yet: a button creates it. */}
      {canEdit && subsets.length === 0 ? (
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
                onError: (error) =>
                  toast.error(
                    isSubsetNameTaken(error)
                      ? t`Another subset of this dataset is already named ${name}. Choose another name.`
                      : t`The subset could not be created. Try again.`,
                  ),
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
                onError: (error) =>
                  toast.error(
                    isSubsetNameTaken(error)
                      ? t`Another subset of this dataset is already named ${name}. Choose another name.`
                      : t`The subset could not be renamed. Try again.`,
                  ),
              },
            )
          }
        />
      ) : null}
      {action?.kind === "delete" ? (
        <DeleteSubsetDialog
          dataset={dataset}
          subset={action.subset}
          subsets={subsets}
          onClose={close}
          onDeleted={(shownNext) => {
            close()
            onSubsetChange(shownNext)
          }}
        />
      ) : null}
    </div>
  )
}
