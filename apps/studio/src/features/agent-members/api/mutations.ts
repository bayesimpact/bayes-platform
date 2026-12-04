import {
  type AddAgentMemberRolesInputDto,
  type AgentMemberRoleParamsDto,
  type AgentParamsDto,
  type InviteAgentMembersInputDto,
  type RemoveAgentMembersInputDto,
  StudioAgentMembersRoutes,
} from "@bayes-platform/studio-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { agentMembersKeys } from "./keys"

/**
 * Gives roles on an agent to several of its members, then reads the members again. All or
 * nothing: the API refuses the whole call when it refuses one member.
 */
export function useAddMemberRoles(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AddAgentMemberRolesInputDto) =>
      apiRequest(StudioAgentMembersRoutes.addRoles, { params: agent, body: input }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentMembersKeys.members(agent.agentId) }),
  })
}

/** Removes several members from an agent, all or nothing, then reads the members again. */
export function useRemoveMembers(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: RemoveAgentMembersInputDto) =>
      apiRequest(StudioAgentMembersRoutes.removeMany, { params: agent, body: input }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentMembersKeys.members(agent.agentId) }),
  })
}

/**
 * Takes one role on an agent from a member, then reads the members again: a member left with
 * no role leaves the list.
 */
export function useRemoveMemberRole(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (role: Pick<AgentMemberRoleParamsDto, "userId" | "roleKey">) =>
      apiRequest(StudioAgentMembersRoutes.removeRole, { params: { ...agent, ...role } }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentMembersKeys.members(agent.agentId) }),
  })
}

/** Invites people to an agent by email, then reads its pending invitations again. */
export function useInviteMembers(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: InviteAgentMembersInputDto) =>
      apiRequest(StudioAgentMembersRoutes.invite, { params: agent, body: input }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentMembersKeys.invitations(agent.agentId) }),
  })
}

/**
 * Deletes a pending invitation to an agent, or takes the agent out of an invitation to its
 * project, then reads the agent's pending invitations again.
 */
export function useRevokeInvitation(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (invitationId: string) =>
      apiRequest(StudioAgentMembersRoutes.revokeInvitation, {
        params: { ...agent, invitationId },
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentMembersKeys.invitations(agent.agentId) }),
  })
}
