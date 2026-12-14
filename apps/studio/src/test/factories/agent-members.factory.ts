import {
  AGENT_OWNER_ROLE_KEY,
  type AgentInvitationOutputDto,
  type AgentMemberOutputDto,
  agentInvitationOutputSchema,
  agentMemberOutputSchema,
  type MemberRoleOutputDto,
} from "@bayes-platform/studio-contracts"
import { daysAgo } from "./invitations.factory"

/** The roles of the catalog held on an agent, as the API names them. */
export const AGENT_ROLES = {
  owner: { key: AGENT_OWNER_ROLE_KEY, name: "Agent owner" },
  admin: { key: "agent_admin", name: "Agent admin" },
  member: { key: "agent_member", name: "Agent member" },
} satisfies Record<string, MemberRoleOutputDto>

/** The roles a member can be given on an agent: an owner's is given nowhere. */
export const ASSIGNABLE_AGENT_ROLES: MemberRoleOutputDto[] = [AGENT_ROLES.admin, AGENT_ROLES.member]

/** A member of an agent, who signed in and holds the member role unless told otherwise. */
export function buildAgentMember(
  overrides: Partial<AgentMemberOutputDto> = {},
): AgentMemberOutputDto {
  return agentMemberOutputSchema.parse({
    userId: crypto.randomUUID(),
    userName: "Sam Sample",
    userEmail: "sam@example.org",
    userHasSignedIn: true,
    roles: [AGENT_ROLES.member],
    createdAt: daysAgo(30),
    ...overrides,
  })
}

/** A pending invitation to an agent, as a member, sent a day ago unless told otherwise. */
export function buildAgentInvitation(
  overrides: Partial<AgentInvitationOutputDto> = {},
): AgentInvitationOutputDto {
  return agentInvitationOutputSchema.parse({
    id: crypto.randomUUID(),
    targetType: "agent",
    invitedEmail: "newcomer@example.org",
    role: "member",
    invitedAt: daysAgo(1),
    agents: [],
    ...overrides,
  })
}
