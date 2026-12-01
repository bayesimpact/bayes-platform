import {
  type AgentParamsDto,
  type ProjectParamsDto,
  StudioAgentMembersRoutes,
} from "@bayes-platform/studio-contracts"
import { queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { agentMembersKeys } from "./keys"

/** The people who hold a role on an agent, with their roles. */
export const agentMembersQueryOptions = (agent: AgentParamsDto) =>
  queryOptions({
    queryKey: agentMembersKeys.members(agent.agentId),
    queryFn: ({ signal }) => apiRequest(StudioAgentMembersRoutes.getAll, { params: agent, signal }),
  })

/** The roles a member can be given on an agent of the project, in the order of the catalog. */
export const assignableAgentRolesQueryOptions = (project: ProjectParamsDto) =>
  queryOptions({
    queryKey: agentMembersKeys.assignableRoles(project.projectId),
    queryFn: async ({ signal }) => {
      const roles = await apiRequest(StudioAgentMembersRoutes.getAssignableRoles, {
        params: project,
        signal,
      })
      return roles.agent
    },
  })

/** The pending invitations to an agent, and those to its project that give the agent. */
export const agentInvitationsQueryOptions = (agent: AgentParamsDto) =>
  queryOptions({
    queryKey: agentMembersKeys.invitations(agent.agentId),
    queryFn: async ({ signal }) => {
      const { invitations } = await apiRequest(StudioAgentMembersRoutes.getInvitations, {
        params: agent,
        signal,
      })
      return invitations
    },
  })
