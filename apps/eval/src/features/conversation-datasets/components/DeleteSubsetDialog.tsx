import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@bayes-platform/app-ui/components/alert-dialog"
import { Button } from "@bayes-platform/app-ui/components/button"
import { Label } from "@bayes-platform/app-ui/components/label"
import { NativeSelect, NativeSelectOption } from "@bayes-platform/app-ui/components/native-select"
import { RadioGroup, RadioGroupItem } from "@bayes-platform/app-ui/components/radio-group"
import type {
  ConversationDatasetParamsDto,
  ConversationDatasetSubsetDeleteQueryDto,
  ConversationDatasetSubsetOutputDto,
  SubsetRecordsOnDeleteDto,
} from "@bayes-platform/eval-contracts"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { useId, useState } from "react"
import { toast } from "sonner"
import { NO_SUBSET, subsetChoiceLabelOf } from "@/lib/dataset-subsets"
import { useDeleteConversationDatasetSubset } from "../api/mutations"

export type DeleteSubsetDialogProps = {
  dataset: ConversationDatasetParamsDto
  /** The subset to delete. */
  subset: ConversationDatasetSubsetOutputDto
  /** Every subset of the dataset, the one to delete included. */
  subsets: ConversationDatasetSubsetOutputDto[]
  onClose: () => void
  /**
   * Once deleted, what shows next, where its records went: the subset they moved to, `NO_SUBSET`
   * when they stay in no subset, or none for all the records when they went with it.
   */
  onDeleted: (shownNext: string | null) => void
}

/**
 * Asks before a subset goes, with the runs that asked it, and what becomes of its records: they
 * stay in the dataset out of any subset, which the dialog offers first, they move to another
 * subset, or they go with it.
 */
export function DeleteSubsetDialog({
  dataset,
  subset,
  subsets,
  onClose,
  onDeleted,
}: DeleteSubsetDialogProps) {
  const { t, i18n } = useLingui()
  const radioIdPrefix = useId()
  const targetSelectId = useId()
  const deleteSubset = useDeleteConversationDatasetSubset(dataset)
  const targets = subsets.filter((candidate) => candidate.id !== subset.id)
  const [records, setRecords] = useState<SubsetRecordsOnDeleteDto>("unassign")
  const [targetId, setTargetId] = useState(targets[0]?.id ?? "")
  // A subset another person deleted meanwhile is no longer a place to move the records to.
  const target = targets.find((candidate) => candidate.id === targetId) ?? null
  const name = subset.name
  const count = subset.recordCount
  // None while the records should move and no subset is chosen to move them to.
  const query: ConversationDatasetSubsetDeleteQueryDto | null =
    // An empty subset has no record to keep: the choice does not show.
    count === 0
      ? { records: "delete" }
      : records !== "move"
        ? { records }
        : target === null
          ? null
          : { records, moveToSubsetId: target.id }
  const handleConfirm = () => {
    if (query === null) return
    deleteSubset.mutate(
      { subsetId: subset.id, query },
      {
        onSuccess: () => {
          if (query.records === "move") {
            const targetName = target?.name ?? ""
            toast.success(t`The subset was deleted. Its records moved to ${targetName}.`)
            onDeleted(query.moveToSubsetId ?? null)
          } else if (query.records === "unassign") {
            toast.success(t`The subset was deleted. Its records stay in the dataset.`)
            onDeleted(NO_SUBSET)
          } else {
            toast.success(t`The subset was deleted.`)
            onDeleted(null)
          }
        },
        onError: () => toast.error(t`The subset could not be deleted. Try again.`),
      },
    )
  }
  return (
    <AlertDialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            <Trans>Delete the subset {name}?</Trans>
          </AlertDialogTitle>
          <AlertDialogDescription>
            {count === 0 ? (
              <Trans>It holds no record. The runs that asked it are deleted too.</Trans>
            ) : (
              <Trans>The runs that asked it are deleted too.</Trans>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {count > 0 ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium">
              <Plural
                value={count}
                one="What becomes of its # record?"
                other="What becomes of its # records?"
              />
            </p>
            <RadioGroup
              value={records}
              onValueChange={(value) =>
                setRecords(value === "move" || value === "delete" ? value : "unassign")
              }
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem id={`${radioIdPrefix}-unassign`} value="unassign" />
                <Label htmlFor={`${radioIdPrefix}-unassign`} className="font-normal">
                  <Trans>Keep them in the dataset, in no subset</Trans>
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem
                  id={`${radioIdPrefix}-move`}
                  value="move"
                  disabled={targets.length === 0}
                />
                <Label htmlFor={`${radioIdPrefix}-move`} className="font-normal">
                  <Trans>Move them to another subset</Trans>
                </Label>
              </div>
              {records === "move" ? (
                <div className="ps-6">
                  <NativeSelect
                    id={targetSelectId}
                    aria-label={t`The subset the records move to`}
                    value={target?.id ?? ""}
                    onChange={(event) => setTargetId(event.target.value)}
                  >
                    {target === null ? (
                      <NativeSelectOption value="" disabled>
                        <Trans>Choose a subset</Trans>
                      </NativeSelectOption>
                    ) : null}
                    {targets.map((candidate) => (
                      <NativeSelectOption key={candidate.id} value={candidate.id}>
                        {subsetChoiceLabelOf(candidate, (value) => i18n.number(value))}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
              ) : null}
              <div className="flex items-center gap-2">
                <RadioGroupItem id={`${radioIdPrefix}-delete`} value="delete" />
                <Label htmlFor={`${radioIdPrefix}-delete`} className="font-normal">
                  <Trans>Delete them with the subset, for good</Trans>
                </Label>
              </div>
            </RadioGroup>
          </div>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>
            <Trans>Cancel</Trans>
          </AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={deleteSubset.isPending || query === null}
            onClick={handleConfirm}
          >
            <Trans comment="Confirms the deletion of a subset of a dataset">
              Delete the subset
            </Trans>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
