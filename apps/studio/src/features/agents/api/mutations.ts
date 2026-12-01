import {
  type AgentCreationTypeDto,
  type AgentDuplicationSourceDto,
  type AgentParamsDto,
  type ProjectParamsDto,
  StudioAgentsRoutes,
  StudioProjectsRoutes,
} from "@bayes-platform/studio-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { refreshStudioWorkspace } from "../load-studio-workspace"

/**
 * Creates an agent in a project, whose settings start as a draft, then reads the person's agents
 * again: the mutation settles once the app holds the new agent, so its page can open.
 */
export function useCreateAgent(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { name: string; type: AgentCreationTypeDto }) =>
      apiRequest(StudioAgentsRoutes.createOne, { params: project, body: input }),
    onSettled: () => refreshStudioWorkspace(queryClient),
  })
}

/**
 * Creates a project in an organization, which its creator owns, then reads the person's
 * projects again: the mutation settles once the app holds the new one, so its page can open.
 */
export function useCreateProject(organizationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { name: string }) =>
      apiRequest(StudioProjectsRoutes.createOne, { params: { organizationId }, body: input }),
    onSettled: () => refreshStudioWorkspace(queryClient),
  })
}

/** Copies an agent into a new agent of its project, then reads the person's agents again. */
export function useDuplicateAgent(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { name: string; source: AgentDuplicationSourceDto }) =>
      apiRequest(StudioAgentsRoutes.duplicateOne, { params: agent, body: input }),
    onSettled: () => refreshStudioWorkspace(queryClient),
  })
}

/** Deletes an agent, then reads the person's agents again: the menu and the home leave it out. */
export function useDeleteAgent(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiRequest(StudioAgentsRoutes.deleteOne, { params: agent }),
    onSettled: () => refreshStudioWorkspace(queryClient),
  })
}
