import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import type { ConversationDatasetRecordOutputDto } from "@bayes-platform/eval-contracts"
import { useLingui } from "@lingui/react/macro"
import type { Table } from "@tanstack/react-table"

export type RecordsSelectAllCheckboxProps = {
  /** The table of the records shown, whose rows the box picks or lets go together. */
  table: Table<ConversationDatasetRecordOutputDto>
}

/**
 * The box at the head of the records' boxes: it picks every record shown, or lets them all go. It
 * is the header itself, as `RecordSelectCheckbox` is the cell.
 */
export function RecordsSelectAllCheckbox({ table }: RecordsSelectAllCheckboxProps) {
  // The table of TanStack Table v8 changes in place, which the React Compiler cannot memoize.
  "use no memo"
  const { t } = useLingui()
  const rowCount = table.getRowModel().rows.length
  const selectedCount = table.getSelectedRowModel().rows.length
  const isAllSelected = rowCount > 0 && selectedCount === rowCount
  return (
    <Checkbox
      checked={isAllSelected}
      indeterminate={selectedCount > 0 && !isAllSelected}
      disabled={rowCount === 0}
      // Some records picked: a dash, where the shared box would show the check of all of them.
      className="data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground data-indeterminate:before:h-0.5 data-indeterminate:before:w-2 data-indeterminate:before:rounded-full data-indeterminate:before:bg-current data-indeterminate:[&_svg]:hidden"
      onCheckedChange={() => table.toggleAllRowsSelected(!isAllSelected)}
      aria-label={t`Select all the records shown`}
    />
  )
}
