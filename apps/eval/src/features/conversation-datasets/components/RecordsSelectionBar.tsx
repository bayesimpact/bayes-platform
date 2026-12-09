import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import type {
  ConversationDatasetParamsDto,
  ConversationDatasetRecordOutputDto,
  ConversationDatasetSubsetOutputDto,
} from "@bayes-platform/eval-contracts"
import { plural } from "@lingui/core/macro"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { ChevronDownIcon, FolderInputIcon, FolderOutputIcon, PlusIcon, XIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { DatasetNameDialog } from "@/components/shared/DatasetNameDialog"
import { isSubsetNameTaken, subsetChoiceLabelOf } from "@/lib/dataset-subsets"
import {
  useCreateConversationDatasetSubset,
  useMoveConversationDatasetRecords,
} from "../api/mutations"

export type RecordsSelectionBarProps = {
  dataset: ConversationDatasetParamsDto
  subsets: ConversationDatasetSubsetOutputDto[]
  /** The subset whose records show, which a move to it would leave as they are; none for all. */
  shownSubset: ConversationDatasetSubsetOutputDto | null
  /** The records picked in the table, maybe none. */
  selectedRecords: ConversationDatasetRecordOutputDto[]
  /** Lets every record go, once they moved or when the person asks. */
  onClear: () => void
}

/**
 * Beside the choice of the subset: how many records are picked, and the ways to move them all to a
 * subset or out of their subset, where they stay in the dataset. It shows before any is picked,
 * its buttons off, so the table does not move under the pointer as the first box is checked.
 */
export function RecordsSelectionBar({
  dataset,
  subsets,
  shownSubset,
  selectedRecords,
  onClear,
}: RecordsSelectionBarProps) {
  const { t, i18n } = useLingui()
  const moveRecords = useMoveConversationDatasetRecords(dataset)
  const createSubset = useCreateConversationDatasetSubset(dataset)
  // The dialog that names a new subset to move the records to.
  const [isCreating, setIsCreating] = useState(false)
  const isMoving = moveRecords.isPending || createSubset.isPending
  const count = selectedRecords.length
  const recordIds = selectedRecords.map((record) => record.id)
  const hasRecordInSubset = selectedRecords.some((record) => record.subsetId !== null)
  // Moving the records shown to the subset they show from would change nothing.
  const targets = subsets.filter((subset) => subset.id !== shownSubset?.id)
  const move = (
    target: ConversationDatasetSubsetOutputDto | null,
    errorMessage = t`The records could not be moved. Try again.`,
  ) =>
    moveRecords.mutate(
      { recordIds, subsetId: target?.id ?? null },
      {
        onSuccess: () => {
          const name = target?.name ?? ""
          toast.success(
            target === null
              ? t({
                  message: plural(count, {
                    one: "# record was taken out of its subset.",
                    other: "# records were taken out of their subset.",
                  }),
                })
              : t({
                  message: plural(count, {
                    one: `# record was moved to ${name}.`,
                    other: `# records were moved to ${name}.`,
                  }),
                  comment: "{name} is the subset the records moved to",
                }),
          )
          onClear()
        },
        onError: () => toast.error(errorMessage),
      },
    )
  return (
    // A border sets the bar apart from the choice of the subset beside it and the table below.
    <div className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-1.5">
      <p
        className={cn("text-sm", count === 0 ? "text-muted-foreground" : "font-medium")}
        aria-live="polite"
      >
        <Plural
          value={count}
          _0="No record selected"
          one="# record selected"
          other="# records selected"
        />
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={count === 0 || isMoving}
            render={<Button variant="outline" size="sm" />}
          >
            <FolderInputIcon data-icon="inline-start" aria-hidden />
            <Trans comment="Opens the list of the subsets the selected records can move to">
              Move to subset
            </Trans>
            <ChevronDownIcon data-icon="inline-end" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-(--anchor-width)">
            {targets.map((target) => (
              <DropdownMenuItem key={target.id} onClick={() => move(target)}>
                {subsetChoiceLabelOf(target, (value) => i18n.number(value))}
              </DropdownMenuItem>
            ))}
            {/* A new subset is a place to move the records to as well. */}
            {targets.length > 0 ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem onClick={() => setIsCreating(true)}>
              <PlusIcon aria-hidden />
              <Trans comment="Creates a subset of a dataset, then moves the selected records to it">
                New subset
              </Trans>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="outline"
          size="sm"
          disabled={!hasRecordInSubset || isMoving}
          onClick={() => move(null)}
        >
          <FolderOutputIcon data-icon="inline-start" aria-hidden />
          <Trans comment="Takes the selected records out of their subset: they stay in the dataset">
            Remove from subset
          </Trans>
        </Button>
        <Button variant="ghost" size="sm" disabled={count === 0} onClick={onClear}>
          <XIcon data-icon="inline-start" aria-hidden />
          <Trans comment="Unchecks every selected record">Clear selection</Trans>
        </Button>
      </div>
      {isCreating ? (
        <DatasetNameDialog
          kind="subset"
          title={<Trans>New subset</Trans>}
          description={
            <Plural
              value={count}
              one="The # record selected moves to it."
              other="The # records selected move to it."
            />
          }
          submitLabel={<Trans comment="Creates a subset of a dataset">Create</Trans>}
          defaultName=""
          isPending={createSubset.isPending}
          onClose={() => setIsCreating(false)}
          onSubmit={(name) =>
            createSubset.mutate(
              { name },
              {
                onSuccess: (created) => {
                  setIsCreating(false)
                  const createdName = created.name
                  // Two requests: a failed move leaves the new subset, empty, which the menu
                  // offers from now on. Creating it again would make a second one of that name.
                  move(
                    created,
                    t`The subset ${createdName} was created, but the records could not be moved to it. Move them to it again.`,
                  )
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
    </div>
  )
}
