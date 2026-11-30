import type {
  AgentParamsDto,
  SubAgentInputDto,
  UpdateAgentSettingsInputDto,
  UpdateEmbedConfigInputDto,
} from "@bayes-platform/studio-contracts"
import { StudioAgentSettingsRoutes } from "@bayes-platform/studio-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { refreshStudioWorkspace } from "@/features/agents"
import { agentVersionsQueryOptions } from "@/features/conversation"
import { apiRequest } from "@/lib/api-client"
import { embedConfigQueryOptions, subAgentsQueryOptions } from "./queries"

/**
 * Writes a change to the draft of an agent's settings, then reads its versions again: the draft
 * the API may have just created joins them, and the playground runs it.
 */
export function useUpdateDraftSettings(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (changes: UpdateAgentSettingsInputDto) =>
      apiRequest(StudioAgentSettingsRoutes.updateDraft, { params: agent, body: changes }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentVersionsQueryOptions(agent).queryKey }),
  })
}

/** Renames an agent, then reads the person's agents again: the sidebar and the switcher name it. */
export function useRenameAgent(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) =>
      apiRequest(StudioAgentSettingsRoutes.renameAgent, { params: agent, body: { name } }),
    onSettled: () => refreshStudioWorkspace(queryClient),
  })
}

/** Turns an MCP server on or off for an agent, then reads which ones are on again. */
export function useToggleMcpServer(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ mcpServerId, isEnabled }: { mcpServerId: string; isEnabled: boolean }) =>
      apiRequest(
        isEnabled
          ? StudioAgentSettingsRoutes.enableMcpServer
          : StudioAgentSettingsRoutes.disableMcpServer,
        { params: { ...agent, mcpServerId } },
      ),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentVersionsQueryOptions(agent).queryKey }),
  })
}

/** Replaces the sub-agents an agent can call, and keeps what the API answers. */
export function useReplaceSubAgents(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (subAgents: SubAgentInputDto[]) =>
      apiRequest(StudioAgentSettingsRoutes.replaceSubAgents, {
        params: agent,
        body: { subAgents },
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(subAgentsQueryOptions(agent).queryKey, saved)
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: subAgentsQueryOptions(agent).queryKey }),
  })
}

/** Changes how an agent is embedded, and keeps what the API answers. */
export function useUpdateEmbedConfig(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (changes: UpdateEmbedConfigInputDto) =>
      apiRequest(StudioAgentSettingsRoutes.updateEmbedConfig, { params: agent, body: changes }),
    onSuccess: (saved) => {
      queryClient.setQueryData(embedConfigQueryOptions(agent).queryKey, saved)
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: embedConfigQueryOptions(agent).queryKey }),
  })
}
