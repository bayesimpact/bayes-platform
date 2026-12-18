import type { AgentParamsDto, SaveVersionInputDto } from "@bayes-platform/studio-contracts"
import { StudioAgentSettingsRoutes } from "@bayes-platform/studio-contracts"
import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query"
import { refreshStudioWorkspace } from "@/features/agents"
import { agentVersionsQueryOptions, invalidateSpeechAvailability } from "@/features/conversation"
import { apiRequest } from "@/lib/api-client"

/**
 * What an action on a version changes: the agent's versions, the voice of the version the
 * playground runs, and the person's agents, which hold the greeting of the settings the
 * playground runs.
 */
const refreshVersions = (queryClient: QueryClient, agent: AgentParamsDto) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: agentVersionsQueryOptions(agent).queryKey }),
    invalidateSpeechAvailability(queryClient, agent),
    refreshStudioWorkspace(queryClient),
  ])

/** Saves the draft as a version, in production too when asked. */
export function useSaveVersion(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ revision, input }: { revision: number; input: SaveVersionInputDto }) =>
      apiRequest(StudioAgentSettingsRoutes.saveVersion, {
        params: { ...agent, revision },
        body: input,
      }),
    onSettled: () => refreshVersions(queryClient, agent),
  })
}

/** Puts a saved version in production. */
export function useSetProductionVersion(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (revision: number) =>
      apiRequest(StudioAgentSettingsRoutes.setProductionVersion, {
        params: { ...agent, revision },
      }),
    onSettled: () => refreshVersions(queryClient, agent),
  })
}

/** Copies the settings of a version into the draft. */
export function useRestoreVersion(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (revision: number) =>
      apiRequest(StudioAgentSettingsRoutes.restoreVersion, { params: { ...agent, revision } }),
    onSettled: () => refreshVersions(queryClient, agent),
  })
}

/** Takes a version out of the history: a saved one for good, the draft with its changes. */
export function useDeleteVersion(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (revision: number) =>
      apiRequest(StudioAgentSettingsRoutes.archiveVersion, { params: { ...agent, revision } }),
    onSettled: () => refreshVersions(queryClient, agent),
  })
}
