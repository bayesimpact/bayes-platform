import { hasOwnKey } from "@bayes-platform/frontend-lib"
import {
  AGENT_OWNER_ROLE_KEY,
  type AgentInvitationOutputDto,
  type AgentMemberOutputDto,
  type MemberRoleOutputDto,
} from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"

/** How many members a page of the table shows. */
export const MEMBERS_PAGE_SIZE = 10

/**
 * The names of the roles of the catalog the app has a text for, by key. A role with no entry
 * shows the name the API gives it.
 */
const ROLE_LABELS = {
  project_owner: msg({ message: "Owner", comment: "A role: who owns a workspace or an agent" }),
  project_admin: msg({ message: "Admin", comment: "A role: who manages a workspace or an agent" }),
  project_member: msg({ message: "Member", comment: "A role: who uses a workspace or an agent" }),
  project_evaluator: msg({ message: "Evaluator", comment: "A role: who evaluates the agents" }),
  agent_owner: msg({ message: "Owner", comment: "A role: who owns a workspace or an agent" }),
  agent_admin: msg({ message: "Admin", comment: "A role: who manages a workspace or an agent" }),
  agent_member: msg({ message: "Member", comment: "A role: who uses a workspace or an agent" }),
} satisfies Record<string, MessageDescriptor>

/** A role's name in the person's language, or its name in the catalog for a role with no text. */
export function roleLabelOf(
  role: MemberRoleOutputDto,
  translate: (descriptor: MessageDescriptor) => string,
): string {
  return hasOwnKey(ROLE_LABELS, role.key) ? translate(ROLE_LABELS[role.key]) : role.name
}

/**
 * The role an invitation gives, in the person's language: an invitation names it without its
 * kind of resource (`admin`), which its target adds (`agent_admin`).
 */
export function invitationRoleLabelOf(
  invitation: Pick<AgentInvitationOutputDto, "targetType" | "role">,
  translate: (descriptor: MessageDescriptor) => string,
): string {
  return roleLabelOf(
    { key: `${invitation.targetType}_${invitation.role}`, name: invitation.role },
    translate,
  )
}

/** What a member is called: their name, or their email while they have none. */
export const memberNameOf = (member: AgentMemberOutputDto): string =>
  member.userName ?? member.userEmail

/** Whether a member owns the agent: an owner is never removed from the members' page. */
export const isAgentOwner = (member: AgentMemberOutputDto): boolean =>
  member.roles.some((role) => role.key === AGENT_OWNER_ROLE_KEY)

/**
 * The members a search and a choice of roles keep: those whose name or email holds the search,
 * whatever the case, and who hold one of the roles when some are picked.
 */
export function filterMembers(
  members: AgentMemberOutputDto[],
  filters: { search: string; roleKeys: string[] },
): AgentMemberOutputDto[] {
  const query = filters.search.trim().toLowerCase()
  return members.filter((member) => {
    const isFound =
      query === "" ||
      (member.userName?.toLowerCase().includes(query) ?? false) ||
      member.userEmail.toLowerCase().includes(query)
    const hasRole =
      filters.roleKeys.length === 0 ||
      member.roles.some((role) => filters.roleKeys.includes(role.key))
    return isFound && hasRole
  })
}

/**
 * The roles the filter offers: those members hold but nobody is given here, such as owner, then
 * the ones a member can be given.
 */
export function filterRolesOf(
  members: AgentMemberOutputDto[],
  assignableRoles: MemberRoleOutputDto[],
): MemberRoleOutputDto[] {
  const assignableKeys = new Set(assignableRoles.map((role) => role.key))
  const heldOnly = new Map<string, MemberRoleOutputDto>()
  for (const member of members) {
    for (const role of member.roles) {
      if (!assignableKeys.has(role.key)) heldOnly.set(role.key, role)
    }
  }
  return [...heldOnly.values(), ...assignableRoles]
}

/**
 * The link to send an invited person, so that they sign in or sign up with the email invited:
 * the home of the platform, with the `login_hint` its sign-in reads (OpenID Connect).
 */
export const invitationLinkOf = (email: string, origin: string): string =>
  `${origin}/?login_hint=${encodeURIComponent(email)}`
