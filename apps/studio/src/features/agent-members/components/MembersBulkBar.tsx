import { Button } from "@bayes-platform/app-ui/components/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import { Plural, Trans } from "@lingui/react/macro"
import { ShieldPlusIcon, Trash2Icon, XIcon } from "lucide-react"

export type MembersBulkBarProps = {
  selectedCount: number
  /** Opens the choice of the roles to add; none hides the action. */
  onAddRoles: (() => void) | null
  /** Asks to remove the members picked; none hides the action. */
  onRemove: (() => void) | null
  /** Whether an owner is among the members picked: they cannot be removed together then. */
  isRemoveBlocked: boolean
  onClearSelection: () => void
}

/** Shown above the table while members are picked: how many, then what to do with them. */
export function MembersBulkBar({
  selectedCount,
  onAddRoles,
  onRemove,
  isRemoveBlocked,
  onClearSelection,
}: MembersBulkBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/50 px-3 py-2">
      <span className="text-sm font-medium">
        <Plural value={selectedCount} one="# member selected" other="# members selected" />
      </span>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {onAddRoles ? (
          <Button variant="outline" size="sm" onClick={onAddRoles}>
            <ShieldPlusIcon aria-hidden />
            <Trans>Add roles</Trans>
          </Button>
        ) : null}
        {onRemove && isRemoveBlocked ? (
          <Tooltip>
            <TooltipTrigger
              render={
                // `aria-disabled`, not `disabled`: the button keeps the focus and the hover its
                // tooltip needs.
                <Button
                  variant="outline"
                  size="sm"
                  aria-disabled
                  className="cursor-not-allowed opacity-50"
                />
              }
            >
              <Trash2Icon aria-hidden />
              <Trans comment="Removes the members picked from the agent">Remove</Trans>
            </TooltipTrigger>
            <TooltipContent>
              <Trans>
                An agent's owners are not removed here. Unselect them to remove the others.
              </Trans>
            </TooltipContent>
          </Tooltip>
        ) : onRemove ? (
          <Button variant="outline" size="sm" onClick={onRemove}>
            <Trash2Icon aria-hidden />
            <Trans comment="Removes the members picked from the agent">Remove</Trans>
          </Button>
        ) : null}
        <Button variant="ghost" size="sm" onClick={onClearSelection}>
          <XIcon aria-hidden />
          <Trans comment="Lets go of the rows picked in a table">Deselect</Trans>
        </Button>
      </div>
    </div>
  )
}
