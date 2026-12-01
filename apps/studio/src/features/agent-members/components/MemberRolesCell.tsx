import { Badge } from "@bayes-platform/app-ui/components/badge"
import { AGENT_OWNER_ROLE_KEY, type MemberRoleOutputDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { roleLabelOf } from "../agent-members"

export type MemberRolesCellProps = {
  /** The roles a member holds on the agent. */
  roles: MemberRoleOutputDto[]
}

/** The roles a member holds on the agent, the owner's standing out. */
export function MemberRolesCell({ roles }: MemberRolesCellProps) {
  const { i18n } = useLingui()
  if (roles.length === 0) {
    return (
      <span className="text-sm text-muted-foreground">
        <Trans>No role</Trans>
      </span>
    )
  }
  return (
    <div className="flex flex-wrap gap-1">
      {roles.map((role) => (
        <Badge key={role.key} variant={role.key === AGENT_OWNER_ROLE_KEY ? "default" : "outline"}>
          {roleLabelOf(role, (descriptor) => i18n._(descriptor))}
        </Badge>
      ))}
    </div>
  )
}
