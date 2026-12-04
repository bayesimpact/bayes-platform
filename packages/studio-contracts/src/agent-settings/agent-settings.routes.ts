import { agentParamsSchema, projectParamsSchema } from "@bayes-platform/chat-contracts"
import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { AGENT_PATH, PROJECT_PATH } from "../common/params.dto"
import {
  agentMcpServerParamsSchema,
  agentModelsOutputSchema,
  agentRevisionParamsSchema,
  createDocumentTagInputSchema,
  defaultEmbeddingModelInputSchema,
  documentTagOutputSchema,
  embedConfigOutputSchema,
  enableEmbeddingModelInputSchema,
  mcpServerInspectionOutputSchema,
  mcpServerOutputSchema,
  mcpServerParamsSchema,
  projectCategoriesOutputSchema,
  projectEmbeddingModelOutputSchema,
  projectEmbeddingModelParamsSchema,
  renameAgentInputSchema,
  replaceSubAgentsInputSchema,
  resourceLibraryOutputSchema,
  saveVersionInputSchema,
  subAgentOutputSchema,
  updateAgentSettingsInputSchema,
  updateAgentSettingsOutputSchema,
  updateEmbedConfigInputSchema,
} from "./agent-settings.dto"

const successOutputSchema = z.object({ success: z.boolean() })
const agentMcpServerPath = `${PROJECT_PATH}/mcp-servers/:mcpServerId/agents/:agentId`
const agentRevisionPath = `${AGENT_PATH}/settings/:revision`

/**
 * What the panel of an agent's settings reads and writes: the routes the editor of apps/web
 * calls, at their own paths.
 */
export const StudioAgentSettingsRoutes = {
  /** The model catalog of a project: what an agent's model and its options may be. */
  getModels: defineSchemaRoute({
    method: "get",
    path: `${PROJECT_PATH}/agent-models`,
    params: projectParamsSchema,
    response: agentModelsOutputSchema,
  }),
  /** Changes the draft of an agent's settings: `agent.settings.draft.update` on the agent. */
  updateDraft: defineSchemaRoute({
    method: "patch",
    path: `${AGENT_PATH}/update-settings`,
    params: agentParamsSchema,
    body: updateAgentSettingsInputSchema,
    response: updateAgentSettingsOutputSchema,
  }),
  /** Renames an agent, at once and outside its draft: `agent.update` on the agent. */
  renameAgent: defineSchemaRoute({
    method: "patch",
    path: AGENT_PATH,
    params: agentParamsSchema,
    body: renameAgentInputSchema,
    response: successOutputSchema,
  }),
  getDocumentTags: defineSchemaRoute({
    method: "get",
    path: `${PROJECT_PATH}/document-tags`,
    params: projectParamsSchema,
    response: z.array(documentTagOutputSchema),
  }),
  /** Creates a tag of the project's documents, which an agent's search can then be kept to. */
  createDocumentTag: defineSchemaRoute({
    method: "post",
    path: `${PROJECT_PATH}/document-tags`,
    params: projectParamsSchema,
    body: createDocumentTagInputSchema,
    response: documentTagOutputSchema,
  }),
  getResourceLibraries: defineSchemaRoute({
    method: "get",
    path: `${PROJECT_PATH}/resource-libraries`,
    params: projectParamsSchema,
    response: z.array(resourceLibraryOutputSchema),
  }),
  getEmbeddingModels: defineSchemaRoute({
    method: "get",
    path: `${PROJECT_PATH}/embedding-models`,
    params: projectParamsSchema,
    response: z.array(projectEmbeddingModelOutputSchema),
  }),
  /** Enables a model on the project and starts the embedding of its documents: `document.update`. */
  enableEmbeddingModel: defineSchemaRoute({
    method: "post",
    path: `${PROJECT_PATH}/embedding-models`,
    params: projectParamsSchema,
    body: enableEmbeddingModelInputSchema,
    response: projectEmbeddingModelOutputSchema,
  }),
  /** Makes a completed model the one new agents of the project search with. */
  setDefaultEmbeddingModel: defineSchemaRoute({
    method: "patch",
    path: `${PROJECT_PATH}/embedding-models/:projectEmbeddingModelId`,
    params: projectEmbeddingModelParamsSchema,
    body: defaultEmbeddingModelInputSchema,
    response: projectEmbeddingModelOutputSchema,
  }),
  /** The projects of an organization, read for the session categories of the agent's own. */
  getOrganizationProjects: defineSchemaRoute({
    method: "get",
    path: "/organizations/:organizationId/projects",
    params: z.strictObject({ organizationId: z.uuid() }),
    response: z.array(projectCategoriesOutputSchema),
  }),
  getMcpServers: defineSchemaRoute({
    method: "get",
    path: `${PROJECT_PATH}/mcp-servers`,
    params: projectParamsSchema,
    response: z.array(mcpServerOutputSchema),
  }),
  /** Connects to an MCP server now, to tell whether it answers and which tools it provides. */
  inspectMcpServer: defineSchemaRoute({
    method: "post",
    path: `${PROJECT_PATH}/mcp-servers/:mcpServerId/inspect`,
    params: mcpServerParamsSchema,
    response: mcpServerInspectionOutputSchema,
  }),
  /** Turns an MCP server on for an agent, at once and outside its draft. */
  enableMcpServer: defineSchemaRoute({
    method: "post",
    path: agentMcpServerPath,
    params: agentMcpServerParamsSchema,
    response: successOutputSchema,
  }),
  disableMcpServer: defineSchemaRoute({
    method: "delete",
    path: agentMcpServerPath,
    params: agentMcpServerParamsSchema,
    response: successOutputSchema,
  }),
  getSubAgents: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/sub-agents`,
    params: agentParamsSchema,
    response: z.array(subAgentOutputSchema),
  }),
  /** Replaces every sub-agent of an agent, at once and outside its draft. */
  replaceSubAgents: defineSchemaRoute({
    method: "put",
    path: `${AGENT_PATH}/sub-agents`,
    params: agentParamsSchema,
    body: replaceSubAgentsInputSchema,
    response: z.array(subAgentOutputSchema),
  }),
  getEmbedConfig: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/embed-config`,
    params: agentParamsSchema,
    response: embedConfigOutputSchema,
  }),
  /** Changes how an agent is embedded, at once and outside its draft. */
  updateEmbedConfig: defineSchemaRoute({
    method: "patch",
    path: `${AGENT_PATH}/embed-config`,
    params: agentParamsSchema,
    body: updateEmbedConfigInputSchema,
    response: embedConfigOutputSchema,
  }),
  /** Saves the draft as a version: `agent.settings.draft.publish` on the agent. */
  saveVersion: defineSchemaRoute({
    method: "post",
    path: `${agentRevisionPath}/createOne`,
    params: agentRevisionParamsSchema,
    body: saveVersionInputSchema,
    response: successOutputSchema,
  }),
  /** Puts a saved version in production: every live channel runs it at once. */
  setProductionVersion: defineSchemaRoute({
    method: "post",
    path: `${agentRevisionPath}/setProduction`,
    params: agentRevisionParamsSchema,
    response: successOutputSchema,
  }),
  /** Copies the settings of a version into the draft: `agent.settings.restore` on the agent. */
  restoreVersion: defineSchemaRoute({
    method: "post",
    path: `${agentRevisionPath}/restore`,
    params: agentRevisionParamsSchema,
    response: successOutputSchema,
  }),
  /** Takes a version out of the history, the draft included: `agent.settings.archive`. */
  archiveVersion: defineSchemaRoute({
    method: "post",
    path: `${agentRevisionPath}/archiveOne`,
    params: agentRevisionParamsSchema,
    response: successOutputSchema,
  }),
}
