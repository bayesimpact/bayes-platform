import { createAgentsMiddleware } from "@/common/features/agents/agents.middleware"
import { agentsSlice } from "@/common/features/agents/agents.slice"
import { projectsSlice } from "@/common/features/projects/projects.slice"
import { agentMembershipsMiddleware } from "@/studio/features/agent-memberships/agent-memberships.middleware"
import { agentMembershipsSlice } from "@/studio/features/agent-memberships/agent-memberships.slice"
import { agentMessageFeedbackMiddleware } from "@/studio/features/agent-message-feedback/agent-message-feedback.middleware"
import { agentMessageFeedbackSlice } from "@/studio/features/agent-message-feedback/agent-message-feedback.slice"
import { agentAnalyticsMiddleware } from "@/studio/features/analytics/agent/agent-analytics.middleware"
import { agentAnalyticsSlice } from "@/studio/features/analytics/agent/agent-analytics.slice"
import { projectAnalyticsMiddleware } from "@/studio/features/analytics/project/analytics.middleware"
import { projectAnalyticsSlice } from "@/studio/features/analytics/project/analytics.slice"
import { conversationReviewMiddleware } from "@/studio/features/conversation-review/conversation-review.middleware"
import { conversationReviewSlice } from "@/studio/features/conversation-review/conversation-review.slice"
import { documentTagsMiddleware } from "@/studio/features/document-tags/document-tags.middleware"
import { documentTagsSlice } from "@/studio/features/document-tags/document-tags.slice"
import { evaluationConversationDatasetsMiddleware } from "@/studio/features/evaluation-conversation-datasets/evaluation-conversation-datasets.middleware"
import { evaluationConversationDatasetsSlice } from "@/studio/features/evaluation-conversation-datasets/evaluation-conversation-datasets.slice"
import { projectMembershipsMiddleware } from "@/studio/features/project-memberships/project-memberships.middleware"
import { projectMembershipsSlice } from "@/studio/features/project-memberships/project-memberships.slice"
import { testCasesMiddleware } from "@/studio/features/test-cases/test-cases.middleware"
import { agentSettingsMiddleware } from "../../common/features/agents/agent-settings/agent-settings.middleware"
import { agentSettingsSlice } from "../../common/features/agents/agent-settings/agent-settings.slice"
import { createSliceManager } from "../../common/store/dynamic-middleware"
import { studioAgentsMiddleware } from "../features/agents/agents.middleware"
import { appCatalogMiddleware } from "../features/app-catalog/app-catalog.middleware"
import { appCatalogSlice } from "../features/app-catalog/app-catalog.slice"
import { appInstallationsMiddleware } from "../features/app-installations/app-installations.middleware"
import { appInstallationsSlice } from "../features/app-installations/app-installations.slice"
import { documentSourcesMiddleware } from "../features/document-sources/document-sources.middleware"
import { documentSourcesSlice } from "../features/document-sources/document-sources.slice"
import { documentsMiddleware } from "../features/documents/documents.middleware"
import { documentsSlice } from "../features/documents/documents.slice"
import { mcpServersMiddleware } from "../features/mcp-servers/mcp-servers.middleware"
import { mcpServersSlice } from "../features/mcp-servers/mcp-servers.slice"
import { studioProjectsMiddleware } from "../features/projects/projects.middleware"
import { resourceLibrariesMiddleware } from "../features/resource-libraries/resource-libraries.middleware"
import { resourceLibrariesSlice } from "../features/resource-libraries/resource-libraries.slice"
import { currentIdsSlice } from "./currentIds.slice"

const studioMiddlewareList = [
  agentAnalyticsMiddleware,
  agentSettingsMiddleware,
  agentMembershipsMiddleware,
  agentMessageFeedbackMiddleware,
  appCatalogMiddleware,
  appInstallationsMiddleware,
  createAgentsMiddleware({ includeDrafts: true }),
  conversationReviewMiddleware,
  documentSourcesMiddleware,
  documentsMiddleware,
  documentTagsMiddleware,
  // The test case dialog picks one of the project's conversation datasets.
  evaluationConversationDatasetsMiddleware,
  mcpServersMiddleware,
  projectAnalyticsMiddleware,
  projectMembershipsMiddleware,
  resourceLibrariesMiddleware,
  studioAgentsMiddleware,
  studioProjectsMiddleware,
  testCasesMiddleware,
]

export const studioSliceList = [
  agentAnalyticsSlice,
  agentSettingsSlice,
  agentMembershipsSlice,
  agentMessageFeedbackSlice,
  appCatalogSlice,
  appInstallationsSlice,
  agentsSlice,
  conversationReviewSlice,
  currentIdsSlice,
  documentSourcesSlice,
  documentsSlice,
  documentTagsSlice,
  evaluationConversationDatasetsSlice,
  mcpServersSlice,
  projectAnalyticsSlice,
  projectMembershipsSlice,
  projectsSlice,
  resourceLibrariesSlice,
]

export const { injectSlices: injectStudioSlices, resetSlices: resetStudioSlices } =
  createSliceManager({
    middlewares: studioMiddlewareList,
    slices: studioSliceList,
  })
