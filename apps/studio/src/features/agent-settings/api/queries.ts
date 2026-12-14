import { pollWhile } from "@bayes-platform/frontend-lib"
import type {
  AgentParamsDto,
  ProjectEmbeddingModelOutputDto,
  ProjectParamsDto,
} from "@bayes-platform/studio-contracts"
import { StudioAgentSettingsRoutes } from "@bayes-platform/studio-contracts"
import { queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { agentSettingsKeys } from "./keys"

/** The models an agent of a project can run, with what each one offers. */
export const agentModelsQueryOptions = (project: ProjectParamsDto) =>
  queryOptions({
    queryKey: agentSettingsKeys.models(project.projectId),
    queryFn: ({ signal }) =>
      apiRequest(StudioAgentSettingsRoutes.getModels, { params: project, signal }),
  })

/** The tags of a project's documents, by name. */
export const documentTagsQueryOptions = (project: ProjectParamsDto) =>
  queryOptions({
    queryKey: agentSettingsKeys.documentTags(project.projectId),
    queryFn: async ({ signal }) => {
      const tags = await apiRequest(StudioAgentSettingsRoutes.getDocumentTags, {
        params: project,
        signal,
      })
      return [...tags].sort((first, second) => first.name.localeCompare(second.name))
    },
  })

/** The resource libraries of a project, by title. */
export const resourceLibrariesQueryOptions = (project: ProjectParamsDto) =>
  queryOptions({
    queryKey: agentSettingsKeys.resourceLibraries(project.projectId),
    queryFn: async ({ signal }) => {
      const libraries = await apiRequest(StudioAgentSettingsRoutes.getResourceLibraries, {
        params: project,
        signal,
      })
      return [...libraries].sort((first, second) => first.title.localeCompare(second.title))
    },
  })

/** How often a project's embedding models are read again while one embeds the documents. */
const EMBEDDING_POLL_IN_MILLISECONDS = 3000

/**
 * The embedding models of a project, with how far each one's embedding is. Read again while a
 * model is pending or processing, so its progress shows and it joins the agent's choices once ready.
 */
export const embeddingModelsQueryOptions = (project: ProjectParamsDto) =>
  queryOptions({
    queryKey: agentSettingsKeys.embeddingModels(project.projectId),
    queryFn: ({ signal }) =>
      apiRequest(StudioAgentSettingsRoutes.getEmbeddingModels, { params: project, signal }),
    refetchInterval: pollWhile<ProjectEmbeddingModelOutputDto[]>(
      (models) =>
        models?.some((model) => model.status === "pending" || model.status === "processing") ??
        false,
      EMBEDDING_POLL_IN_MILLISECONDS,
    ),
  })

/** The categories the conversations of a project's agents are sorted in. */
export const sessionCategoriesQueryOptions = (project: ProjectParamsDto) =>
  queryOptions({
    queryKey: agentSettingsKeys.sessionCategories(project.projectId),
    queryFn: async ({ signal }) => {
      // The API lists them on the project, among the projects of its organization.
      const projects = await apiRequest(StudioAgentSettingsRoutes.getOrganizationProjects, {
        params: { organizationId: project.organizationId },
        signal,
      })
      return (
        projects.find((candidate) => candidate.id === project.projectId)?.agentSessionCategories ??
        []
      )
    },
  })

/** The MCP servers of a project, those the platform provides included. */
export const mcpServersQueryOptions = (project: ProjectParamsDto) =>
  queryOptions({
    queryKey: agentSettingsKeys.mcpServers(project.projectId),
    queryFn: ({ signal }) =>
      apiRequest(StudioAgentSettingsRoutes.getMcpServers, { params: project, signal }),
  })

/**
 * A live connection to an MCP server: whether it answers, and its tools. It is asked for only
 * when a person wants to see the tools, and kept until they ask again: opening an agent must
 * not connect to every server of the project.
 */
export const mcpServerInspectionQueryOptions = (project: ProjectParamsDto, mcpServerId: string) =>
  queryOptions({
    queryKey: agentSettingsKeys.mcpServerInspection(mcpServerId),
    queryFn: ({ signal }) =>
      apiRequest(StudioAgentSettingsRoutes.inspectMcpServer, {
        params: { ...project, mcpServerId },
        signal,
      }),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  })

/** The sub-agents an agent can call. */
export const subAgentsQueryOptions = (agent: AgentParamsDto) =>
  queryOptions({
    queryKey: agentSettingsKeys.subAgents(agent.agentId),
    queryFn: ({ signal }) =>
      apiRequest(StudioAgentSettingsRoutes.getSubAgents, { params: agent, signal }),
  })

/** How an agent is embedded outside the platform. */
export const embedConfigQueryOptions = (agent: AgentParamsDto) =>
  queryOptions({
    queryKey: agentSettingsKeys.embedConfig(agent.agentId),
    queryFn: ({ signal }) =>
      apiRequest(StudioAgentSettingsRoutes.getEmbedConfig, { params: agent, signal }),
  })
