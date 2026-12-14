import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import type { ConversationDatasetRecordOutputDto } from "@bayes-platform/eval-contracts"
import { useLingui } from "@lingui/react/macro"
import type { Row } from "@tanstack/react-table"

export type RecordSelectCheckboxProps = {
  /** The row of the record, whose selection picks it for a move to a subset. */
  row: Row<ConversationDatasetRecordOutputDto>
}

/**
 * The box of a record's row that picks it, to move it to a subset or out of its subset with
 * others. It is the cell itself, as `RunCompareCheckbox` is, so the box keeps the focus once checked.
 */
export function RecordSelectCheckbox({ row }: RecordSelectCheckboxProps) {
  // The row of TanStack Table v8 changes in place, which the React Compiler cannot memoize.
  "use no memo"
  const { t } = useLingui()
  const rowNumber = row.index + 1
  return (
    <Checkbox
      checked={row.getIsSelected()}
      onCheckedChange={() => row.toggleSelected()}
      aria-label={t({
        message: `Select record ${rowNumber}`,
        comment: "A record's number in the table",
      })}
    />
  )
}
