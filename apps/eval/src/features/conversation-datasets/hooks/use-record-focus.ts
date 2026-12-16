import type { ConversationDatasetRecordOutputDto } from "@bayes-platform/eval-contracts"
import { useEffect, useEffectEvent, useRef } from "react"

/**
 * Keeps the focus in the records' section when an action takes a record out of the table, which
 * would else leave it nowhere: on the record's own button while it is there, then on the next
 * record's, then on the one before, then on the choice of the status.
 */
export function useRecordFocus(records: ConversationDatasetRecordOutputDto[]) {
  const sectionRef = useRef<HTMLElement>(null)
  const recordIds = useRef<string[]>([])
  const isStatusChanging = useRef(false)

  const find = (selector: string) =>
    sectionRef.current?.querySelector<HTMLElement>(selector) ?? null
  /** The button that chooses the status of the records shown, which never leaves the section. */
  const filterButton = () => find("[data-records-status-filter] button")
  /** Where the focus goes after the last action on a record. */
  const focusTarget = () => {
    for (const recordId of recordIds.current) {
      const button = find(`[data-record-actions="${recordId}"]`)
      if (button) return button
    }
    return filterButton()
  }

  const moveFocus = useEffectEvent(() => focusTarget()?.focus())

  // The rows of the table in the page: the browser drops the focus with the row a new status takes
  // away, so it moves once the row is gone.
  useEffect(() => {
    if (!isStatusChanging.current) return
    isStatusChanging.current = false
    const isRowGone = !records.some(({ id }) => id === recordIds.current[0])
    // The person may have moved it elsewhere meanwhile.
    if (isRowGone && document.activeElement === document.body) moveFocus()
  }, [records])

  /** Keeps the record and its neighbors, as the table shows them now. */
  const keepNeighbors = (record: ConversationDatasetRecordOutputDto) => {
    const index = records.findIndex(({ id }) => id === record.id)
    recordIds.current = [record, records[index + 1], records[index - 1]].flatMap((candidate) =>
      candidate ? [candidate.id] : [],
    )
  }

  return {
    sectionRef,
    filterButton,
    /** For the `finalFocus` of the dialog of a record. */
    focusTarget,
    /** Call it as the dialog of a record opens. */
    onDialogOpen: keepNeighbors,
    /** Call it as the status of a record changes from its row. */
    onStatusChange: (record: ConversationDatasetRecordOutputDto) => {
      keepNeighbors(record)
      isStatusChanging.current = true
    },
  }
}
