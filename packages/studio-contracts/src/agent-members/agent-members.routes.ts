import { agentParamsSchema, projectParamsSchema } from "@bayes-platform/chat-contracts"
import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { AGENT_PATH, PROJECT_PATH } from "../common/params.dto"
import {
  addAgentMemberRolesInputSchema,
  agentInvitationParamsSchema,
  agentInvitationsOutputSchema,
  agentMembersOutputSchema,
  assignableRolesOutputSchema,
  inviteAgentMembersInputSchema,
  inviteAgentMembersOutputSchema,
  memberChangeOutputSchema,
  removeAgentMembersInputSchema,
} from "./agent-members.dto"

/** The members of an agent, their roles and the invitations to it. */
export const StudioAgentMembersRoutes = {
  /** Everyone with a role on the agent: `agent.member.read`. */
  getAll: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/users`,
    params: agentParamsSchema,
    response: agentMembersOutputSchema,
  }),
  /** Gives roles on the agent to several members, all or nothing: `agent.member.update`. */
  addRoles: defineSchemaRoute({
    method: "post",
    path: `${AGENT_PATH}/users/roles`,
    params: agentParamsSchema,
    body: addAgentMemberRolesInputSchema,
    response: memberChangeOutputSchema,
  }),
  /** Removes several members from the agent, all or nothing: `agent.member.delete`. */
  removeMany: defineSchemaRoute({
    method: "post",
    path: `${AGENT_PATH}/users/delete`,
    params: agentParamsSchema,
    body: removeAgentMembersInputSchema,
    response: memberChangeOutputSchema,
  }),
  /** The roles a member can be given, by kind of resource: `project.member.read`. */
  getAssignableRoles: defineSchemaRoute({
    method: "get",
    path: `${PROJECT_PATH}/roles`,
    params: projectParamsSchema,
    response: assignableRolesOutputSchema,
  }),
  /**
   * The pending invitations to the agent, and those to its project that give the agent:
   * `agent.member.invite`.
   */
  getInvitations: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/invitations`,
    params: agentParamsSchema,
    response: agentInvitationsOutputSchema,
  }),
  /** Invites people to the agent by email: `agent.member.invite`. */
  invite: defineSchemaRoute({
    method: "post",
    path: `${AGENT_PATH}/invitations`,
    params: agentParamsSchema,
    body: inviteAgentMembersInputSchema,
    response: inviteAgentMembersOutputSchema,
  }),
  /**
   * Deletes an invitation to the agent, or takes the agent out of an invitation to its project:
   * `agent.member.invite`.
   */
  revokeInvitation: defineSchemaRoute({
    method: "delete",
    path: `${AGENT_PATH}/invitations/:invitationId`,
    params: agentInvitationParamsSchema,
    response: memberChangeOutputSchema,
  }),
}
