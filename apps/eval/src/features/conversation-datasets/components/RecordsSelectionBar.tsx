import { Button } from "@bayes-platform/app-ui/components/button"
import type {
  ConversationDatasetParamsDto,
  ConversationDatasetRecordOutputDto,
  ConversationDatasetSubsetOutputDto,
} from "@bayes-platform/eval-contracts"
import { Plural, Trans } from "@lingui/react/macro"
import { cn } from "cn"
import { XIcon } from "lucide-react"
import type { RecordStatus } from "@/lib/record-status"
import { MoveRecordsActions } from "./MoveRecordsActions"
import { SetRecordsStatusMenu } from "./SetRecordsStatusMenu"

export type RecordsSelectionBarProps = {
  dataset: ConversationDatasetParamsDto
  subsets: ConversationDatasetSubsetOutputDto[]
  /** The subset whose records show, which a move to it would leave as they are; none for all. */
  shownSubset: ConversationDatasetSubsetOutputDto | null
  /** The records picked in the table, maybe none. */
  selectedRecords: ConversationDatasetRecordOutputDto[]
  isStatusPending: boolean
  /** Gives the records picked that status. */
  onSetStatus: (status: RecordStatus) => void
  /** Lets every record go, once they changed or when the person asks. */
  onClear: () => void
  /** Where the focus goes once a status is chosen: the bar's own buttons turn off. */
  focusAfterStatus: () => HTMLElement | null
}

/**
 * Beside the choices of the records that show: how many are picked, and the ways to change them
 * all: their status and, in a dataset with subsets, their subset. It shows before any is picked,
 * its buttons off, so the table does not move under the pointer as the first box is checked.
 */
export function RecordsSelectionBar({
  dataset,
  subsets,
  shownSubset,
  selectedRecords,
  isStatusPending,
  onSetStatus,
  onClear,
  focusAfterStatus,
}: RecordsSelectionBarProps) {
  const count = selectedRecords.length
  return (
    // A border sets the bar apart from the choices beside it and the table below.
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
        <SetRecordsStatusMenu
          disabled={count === 0 || isStatusPending}
          onSetStatus={onSetStatus}
          focusAfterStatus={focusAfterStatus}
        />
        {subsets.length > 0 ? (
          <MoveRecordsActions
            dataset={dataset}
            subsets={subsets}
            shownSubset={shownSubset}
            selectedRecords={selectedRecords}
            disabled={isStatusPending}
            onMoved={onClear}
          />
        ) : null}
        <Button variant="ghost" size="sm" disabled={count === 0} onClick={onClear}>
          <XIcon data-icon="inline-start" aria-hidden />
          <Trans comment="Unchecks every selected record">Clear selection</Trans>
        </Button>
      </div>
    </div>
  )
}
