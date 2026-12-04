import { Badge } from "@bayes-platform/app-ui/components/badge"
import type { AgentMemberOutputDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { memberNameOf } from "../agent-members"

export type MemberNameCellProps = {
  member: AgentMemberOutputDto
  /** Whether the member is the signed-in person. */
  isCurrentUser: boolean
}

/**
 * Who a member is: their name, with their email under it, and a mark on the person's own row
 * and on a member added by email who never signed in.
 */
export function MemberNameCell({ member, isCurrentUser }: MemberNameCellProps) {
  return (
    <div className="flex flex-col">
      <span className="flex flex-wrap items-center gap-2 font-medium">
        {memberNameOf(member)}
        {isCurrentUser ? (
          <Badge variant="secondary">
            <Trans comment="Marks the signed-in person's own row in a list of members">You</Trans>
          </Badge>
        ) : null}
        {member.userHasSignedIn ? null : (
          <Badge variant="outline" className="text-muted-foreground">
            <Trans>Never signed in</Trans>
          </Badge>
        )}
      </span>
      {member.userName ? (
        <span className="text-sm text-muted-foreground">{member.userEmail}</span>
      ) : null}
    </div>
  )
}
