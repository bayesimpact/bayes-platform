import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { ChevronDownIcon, FolderInputIcon, FolderOutputIcon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { subsetChoiceLabelOf } from "@/lib/dataset-subsets"
import { useMoveConversationDatasetRecords } from "../api/mutations"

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
  const count = selectedRecords.length
  const recordIds = selectedRecords.map((record) => record.id)
  const hasRecordInSubset = selectedRecords.some((record) => record.subsetId !== null)
  // Moving the records shown to the subset they show from would change nothing.
  const targets = subsets.filter((subset) => subset.id !== shownSubset?.id)
  const move = (target: ConversationDatasetSubsetOutputDto | null) =>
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
        onError: () => toast.error(t`The records could not be moved. Try again.`),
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
        {targets.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={count === 0 || moveRecords.isPending}
              render={<Button variant="outline" size="sm" />}
            >
              <FolderInputIcon data-icon="inline-start" aria-hidden />
              <Trans comment="Opens the list of the subsets the selected records can move to">
                Move to subset
              </Trans>
              <ChevronDownIcon data-icon="inline-end" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {targets.map((target) => (
                <DropdownMenuItem key={target.id} onClick={() => move(target)}>
                  {subsetChoiceLabelOf(target, (value) => i18n.number(value))}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          disabled={!hasRecordInSubset || moveRecords.isPending}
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
    </div>
  )
}
