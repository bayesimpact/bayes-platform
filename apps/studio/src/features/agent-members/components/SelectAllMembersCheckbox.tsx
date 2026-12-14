import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import type { AgentMemberOutputDto } from "@bayes-platform/studio-contracts"
import { useLingui } from "@lingui/react/macro"
import type { Table } from "@tanstack/react-table"

export type SelectAllMembersCheckboxProps = {
  /** The table of members, whose rows the box picks or lets go together. */
  table: Table<AgentMemberOutputDto>
}

/** The box at the head of the members' boxes: it picks every member that can be, or none. */
export function SelectAllMembersCheckbox({ table }: SelectAllMembersCheckboxProps) {
  // The table of TanStack Table v8 changes in place, which the React Compiler cannot memoize.
  "use no memo"
  const { t } = useLingui()
  return (
    <Checkbox
      checked={table.getIsAllRowsSelected()}
      indeterminate={table.getIsSomeRowsSelected()}
      onCheckedChange={() => table.toggleAllRowsSelected()}
      aria-label={t`Select all`}
    />
  )
}
