import type { AgentParamsDto, AgentTypeDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useSuspenseQueries } from "@tanstack/react-query"
import { AgentPageHeader } from "@/components/shared/AgentPageHeader"
import { PageContainer } from "@/components/shared/PageContainer"
import { agentMembersQueryOptions, assignableAgentRolesQueryOptions } from "../api/queries"
import type { AgentMembersSearch } from "../schemas"
import { InviteMembersButton } from "./InviteMembersButton"
import { MembersTable } from "./MembersTable"
import { PendingInvitations } from "./PendingInvitations"

export type MembersPageProps = {
  agent: AgentParamsDto
  agentName: string
  agentType: AgentTypeDto
  /** The signed-in person, whose own row cannot be picked. */
  currentUserId: string
  /** What the person may do with the agent's members, beyond reading them. */
  canInvite: boolean
  canUpdateRoles: boolean
  canRemoveMembers: boolean
  /** The search, the roles kept and the page of the list, as the URL holds them. */
  search: AgentMembersSearch
  onSearchChange: (changes: Partial<AgentMembersSearch>) => void
}

/**
 * The members of an agent, as the Studio of apps/web shows them: everyone who holds a role on
 * the agent, then the invitations nobody answered yet. A person who may invite gets the button
 * that does, and the pending invitations.
 */
export function MembersPage({
  agent,
  agentName,
  agentType,
  currentUserId,
  canInvite,
  canUpdateRoles,
  canRemoveMembers,
  search,
  onSearchChange,
}: MembersPageProps) {
  const [{ data: members }, { data: roles }] = useSuspenseQueries({
    queries: [agentMembersQueryOptions(agent), assignableAgentRolesQueryOptions(agent)],
  })
  return (
    <PageContainer>
      <AgentPageHeader
        title={<Trans comment="The page of the people who can use an agent">Members</Trans>}
        agent={agent}
        agentName={agentName}
        agentType={agentType}
        actions={canInvite ? <InviteMembersButton agent={agent} /> : undefined}
      />
      <p className="text-sm text-muted-foreground">
        <Trans>Everyone who can use this agent, and the roles they hold on it.</Trans>
      </p>
      <MembersTable
        agent={agent}
        agentName={agentName}
        members={members}
        roles={roles}
        currentUserId={currentUserId}
        canUpdateRoles={canUpdateRoles}
        canRemoveMembers={canRemoveMembers}
        search={search}
        onSearchChange={onSearchChange}
      />
      {canInvite ? <PendingInvitations agent={agent} agentName={agentName} /> : null}
    </PageContainer>
  )
}
