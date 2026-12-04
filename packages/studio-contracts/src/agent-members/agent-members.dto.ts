import { agentParamsSchema } from "@bayes-platform/chat-contracts"
import { z } from "zod"
import { invitationTargetTypeSchema } from "../invitations/invitations.dto"

/** The permissions on an agent's members and on the roles of its project (see the catalog). */
export {
  AGENT_MEMBER_DELETE_PERMISSION,
  AGENT_MEMBER_INVITE_PERMISSION,
  AGENT_MEMBER_READ_PERMISSION,
  AGENT_MEMBER_UPDATE_PERMISSION,
  PROJECT_MEMBER_READ_PERMISSION,
} from "@bayes-platform/permissions"

/** The role an agent's owners hold, which nobody is given or loses from the members' page. */
export const AGENT_OWNER_ROLE_KEY = "agent_owner" as const

/** How many members one bulk call acts on, at most. */
export const MAX_MEMBERS_PER_BULK_ACTION = 200

/** How many roles one bulk call gives the members of an agent, at most. */
export const MAX_AGENT_ROLES_PER_BULK_ACTION = 3

/** How many people one call invites, at most. */
export const MAX_EMAILS_PER_INVITATION = 200

/** A role of the catalog: its key, and its name for a role the app has no text for. */
export const memberRoleOutputSchema = z.object({
  key: z.string(),
  name: z.string(),
})

export type MemberRoleOutputDto = z.output<typeof memberRoleOutputSchema>

/** A person with access to an agent, with every role they hold on it. */
export const agentMemberOutputSchema = z.object({
  userId: z.uuid(),
  userName: z.string().nullable(),
  userEmail: z.string(),
  /** False while the member was added by email and has never signed in. */
  userHasSignedIn: z.boolean(),
  roles: z.array(memberRoleOutputSchema),
  createdAt: z.number(),
})

export type AgentMemberOutputDto = z.output<typeof agentMemberOutputSchema>

export const agentMembersOutputSchema = z.array(agentMemberOutputSchema)

/** The roles a member can be given on each kind of resource: the app reads an agent's. */
export const assignableRolesOutputSchema = z.object({
  agent: z.array(memberRoleOutputSchema),
})

/** The members a bulk call acts on: distinct user ids. */
const memberUserIdsSchema = z.array(z.uuid()).min(1).max(MAX_MEMBERS_PER_BULK_ACTION)

/** Gives roles on the agent to every member listed. All or nothing: one refusal changes nobody. */
export const addAgentMemberRolesInputSchema = z.strictObject({
  userIds: memberUserIdsSchema,
  roleKeys: z.array(z.string().min(1)).min(1).max(MAX_AGENT_ROLES_PER_BULK_ACTION),
})

export type AddAgentMemberRolesInputDto = z.input<typeof addAgentMemberRolesInputSchema>

/** Removes every member listed from the agent. All or nothing: one refusal removes nobody. */
export const removeAgentMembersInputSchema = z.strictObject({
  userIds: memberUserIdsSchema,
})

export type RemoveAgentMembersInputDto = z.input<typeof removeAgentMembersInputSchema>

/** The params of the route under one role of one member of an agent. */
export const agentMemberRoleParamsSchema = agentParamsSchema.extend({
  userId: z.uuid(),
  /** A role of the catalog the member holds on the agent: `agent_admin`, `agent_member`. */
  roleKey: z.string().min(1),
})

export type AgentMemberRoleParamsDto = z.output<typeof agentMemberRoleParamsSchema>

/** The answer of a change to an agent's members or invitations. */
export const memberChangeOutputSchema = z.object({ success: z.boolean() })

/** The languages an invitation email can be written in. */
export const invitationEmailLanguageSchema = z.enum(["en", "fr"])

export type InvitationEmailLanguageDto = z.output<typeof invitationEmailLanguageSchema>

/**
 * A pending invitation an agent's managers see: to the agent itself, or to its project when that
 * invitation gives the agent too.
 */
export const agentInvitationOutputSchema = z.object({
  id: z.uuid(),
  targetType: invitationTargetTypeSchema,
  invitedEmail: z.string(),
  /** The role the invitation grants, as the API names it: `member`, `admin`... */
  role: z.string(),
  invitedAt: z.number(),
  /** The agents a project invitation also gives. Empty for the others, and for a project admin. */
  agents: z.array(z.object({ id: z.uuid(), name: z.string() })),
})

export type AgentInvitationOutputDto = z.output<typeof agentInvitationOutputSchema>

export const agentInvitationsOutputSchema = z.object({
  invitations: z.array(agentInvitationOutputSchema),
})

/** Invites people to an agent, by email. */
export const inviteAgentMembersInputSchema = z.strictObject({
  emails: z.array(z.email()).min(1).max(MAX_EMAILS_PER_INVITATION),
  /** The inviter's language: the email is written in it. */
  language: invitationEmailLanguageSchema,
})

export type InviteAgentMembersInputDto = z.input<typeof inviteAgentMembersInputSchema>

/** What an invitation call did: the app reads whether the platform emailed the people invited. */
export const inviteAgentMembersOutputSchema = z.object({
  emailSent: z.boolean(),
})

/** The params of the routes under one invitation to an agent. */
export const agentInvitationParamsSchema = agentParamsSchema.extend({
  invitationId: z.uuid(),
})
