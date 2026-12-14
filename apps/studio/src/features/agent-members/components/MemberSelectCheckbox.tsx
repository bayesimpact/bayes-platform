import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import type { AgentMemberOutputDto } from "@bayes-platform/studio-contracts"
import { useLingui } from "@lingui/react/macro"
import type { Row } from "@tanstack/react-table"
import { memberNameOf } from "../agent-members"

export type MemberSelectCheckboxProps = {
  /** The row of the member, whose selection the bulk actions act on. */
  row: Row<AgentMemberOutputDto>
}

/**
 * The box of a member's row, which picks them for the bulk actions. A row that cannot be picked,
 * as the person's own, shows the box off.
 */
export function MemberSelectCheckbox({ row }: MemberSelectCheckboxProps) {
  // The row of TanStack Table v8 changes in place, which the React Compiler cannot memoize.
  "use no memo"
  const { t } = useLingui()
  const name = memberNameOf(row.original)
  return (
    <Checkbox
      checked={row.getIsSelected()}
      disabled={!row.getCanSelect()}
      onCheckedChange={() => row.toggleSelected()}
      aria-label={t`Select ${name}`}
    />
  )
}
