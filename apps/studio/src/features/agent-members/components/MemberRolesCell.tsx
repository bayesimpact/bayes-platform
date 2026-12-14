import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import { AGENT_OWNER_ROLE_KEY, type MemberRoleOutputDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { XIcon } from "lucide-react"
import { roleLabelOf } from "../agent-members"

export type MemberRolesCellProps = {
  /** The roles a member holds on the agent. */
  roles: MemberRoleOutputDto[]
  /**
   * Asks to take one role from the member. None where the person may not, and on their own row:
   * the roles then only show.
   */
  onRemoveRole: ((role: MemberRoleOutputDto) => void) | null
}

/**
 * The roles a member holds on the agent, the owner's standing out. Where the person may change
 * them, each role is removed on its own, as on the page of a member in the Studio of apps/web:
 * all but the owner's, which says why it stays.
 */
export function MemberRolesCell({ roles, onRemoveRole }: MemberRolesCellProps) {
  const { t, i18n } = useLingui()
  if (roles.length === 0) {
    return (
      <span className="text-sm text-muted-foreground">
        <Trans>No role</Trans>
      </span>
    )
  }
  return (
    <div className="flex flex-wrap gap-1">
      {roles.map((heldRole) => {
        const isOwnerRole = heldRole.key === AGENT_OWNER_ROLE_KEY
        const role = roleLabelOf(heldRole, (descriptor) => i18n._(descriptor))
        return (
          <Badge
            key={heldRole.key}
            variant={isOwnerRole ? "default" : "outline"}
            className={onRemoveRole ? "pr-1" : undefined}
          >
            {role}
            {onRemoveRole === null ? null : isOwnerRole ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    // `aria-disabled`, not `disabled`: the button keeps the focus and the hover
                    // its tooltip needs.
                    <button
                      type="button"
                      aria-disabled
                      aria-label={t`${role} cannot be removed`}
                      className="cursor-not-allowed rounded-sm p-0.5 opacity-40"
                    />
                  }
                >
                  <XIcon aria-hidden className="size-3" />
                </TooltipTrigger>
                <TooltipContent>
                  <Trans>
                    The owner role is set when the workspace or the agent is created, and is not
                    changed here.
                  </Trans>
                </TooltipContent>
              </Tooltip>
            ) : (
              <button
                type="button"
                aria-label={t`Remove ${role}`}
                className="rounded-sm p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => onRemoveRole(heldRole)}
              >
                <XIcon aria-hidden className="size-3" />
              </button>
            )}
          </Badge>
        )
      })}
    </div>
  )
}
