import type {
  AgentParamsDto,
  EmbeddingModelNameDto,
  ProjectParamsDto,
  SubAgentInputDto,
  UpdateAgentSettingsInputDto,
  UpdateEmbedConfigInputDto,
} from "@bayes-platform/studio-contracts"
import { StudioAgentSettingsRoutes } from "@bayes-platform/studio-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { refreshStudioWorkspace } from "@/features/agents"
import {
  agentVersionsQueryOptions,
  documentTagsQueryOptions,
  invalidateSpeechAvailability,
} from "@/features/conversation"
import { apiRequest } from "@/lib/api-client"
import {
  embedConfigQueryOptions,
  embeddingModelsQueryOptions,
  subAgentsQueryOptions,
} from "./queries"

/**
 * Writes a change to the draft of an agent's settings, then reads its versions and the person's
 * agents again: the draft the API may have just created joins the versions, the playground runs
 * it, and the agent holds it with its greeting. The voice the playground offers is read again
 * too: turning the dictation on shows the microphone at once.
 */
export function useUpdateDraftSettings(agent: AgentParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (changes: UpdateAgentSettingsInputDto) =>
      apiRequest(StudioAgentSettingsRoutes.updateDraft, { params: agent, body: changes }),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: agentVersionsQueryOptions(agent).queryKey }),
        invalidateSpeechAvailability(queryClient, agent),
        refreshStudioWorkspace(queryClient),
      ]),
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

/**
 * Replaces the sub-agents an agent can call, and keeps what the API answers. `onSaved` runs here,
 * not where the save is asked: the tab that asked may be gone before the answer, when another
 * tab shows, and the panel must still forget the changes it kept for it.
 */
export function useReplaceSubAgents(agent: AgentParamsDto, onSaved: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (subAgents: SubAgentInputDto[]) =>
      apiRequest(StudioAgentSettingsRoutes.replaceSubAgents, {
        params: agent,
        body: { subAgents },
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(subAgentsQueryOptions(agent).queryKey, saved)
      onSaved()
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: subAgentsQueryOptions(agent).queryKey }),
  })
}

/**
 * Changes how an agent is embedded, and keeps what the API answers. `onSaved` runs here, not
 * where the save is asked, as for the sub-agents: the tab that asked may be gone before the answer.
 */
export function useUpdateEmbedConfig(agent: AgentParamsDto, onSaved: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (changes: UpdateEmbedConfigInputDto) =>
      apiRequest(StudioAgentSettingsRoutes.updateEmbedConfig, { params: agent, body: changes }),
    onSuccess: (saved) => {
      queryClient.setQueryData(embedConfigQueryOptions(agent).queryKey, saved)
      onSaved()
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: embedConfigQueryOptions(agent).queryKey }),
  })
}

/** Enables an embedding model on a project, which starts the embedding of its documents. */
export function useEnableEmbeddingModel(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (modelName: EmbeddingModelNameDto) =>
      apiRequest(StudioAgentSettingsRoutes.enableEmbeddingModel, {
        params: project,
        body: { modelName },
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: embeddingModelsQueryOptions(project).queryKey }),
  })
}

/** Makes a ready embedding model the one new agents of the project search with. */
export function useSetDefaultEmbeddingModel(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (projectEmbeddingModelId: string) =>
      apiRequest(StudioAgentSettingsRoutes.setDefaultEmbeddingModel, {
        params: { ...project, projectEmbeddingModelId },
        body: { isDefault: true },
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: embeddingModelsQueryOptions(project).queryKey }),
  })
}

/** Creates a tag of the project's documents, and adds it to the tags the tab lists. */
export function useCreateDocumentTag(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) =>
      apiRequest(StudioAgentSettingsRoutes.createDocumentTag, { params: project, body: { name } }),
    onSuccess: (created) => {
      queryClient.setQueryData(documentTagsQueryOptions(project).queryKey, (tags) =>
        [...(tags ?? []), created].sort((first, second) => first.name.localeCompare(second.name)),
      )
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: documentTagsQueryOptions(project).queryKey }),
  })
}
