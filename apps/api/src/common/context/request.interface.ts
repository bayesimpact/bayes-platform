import type { Agent } from "@/domains/agents/agent.entity"
import type { ConversationAgentSession } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.entity"
import type { AgentCsvExtractionRun } from "@/domains/agents/csv-extraction-runs/agent-csv-extraction-run.entity"
import type { ExtractionAgentSession } from "@/domains/agents/extraction-agent-sessions/extraction-agent-session.entity"
import type { AgentMembershipModel } from "@/domains/agents/memberships/agent-membership.model"
import type { Document } from "@/domains/documents/document.entity"
import type { DocumentTag } from "@/domains/documents/tags/document-tag.entity"
import type { EvaluationConversationDataset } from "@/domains/evaluations/conversation/datasets/evaluation-conversation-dataset.entity"
import type { EvaluationConversationRunSeries } from "@/domains/evaluations/conversation/run-series/evaluation-conversation-run-series.entity"
import type { EvaluationConversationRun } from "@/domains/evaluations/conversation/runs/evaluation-conversation-run.entity"
import type { EvaluationExtractionDataset } from "@/domains/evaluations/extraction/datasets/evaluation-extraction-dataset.entity"
import type { EvaluationExtractionDatasetDocument } from "@/domains/evaluations/extraction/datasets/evaluation-extraction-dataset-document.entity"
import type { EvaluationExtractionRunSeries } from "@/domains/evaluations/extraction/run-series/evaluation-extraction-run-series.entity"
import type { EvaluationExtractionRun } from "@/domains/evaluations/extraction/runs/evaluation-extraction-run.entity"
import type { McpServer } from "@/domains/mcp-servers/mcp-server.entity"
import type { OrganizationMembershipContextModel } from "@/domains/organizations/memberships/organization-membership.model"
import type {
  ProjectMembershipContextModel,
  ProjectMembershipModel,
} from "@/domains/projects/memberships/project-membership.model"
import type { Project } from "@/domains/projects/project.entity"
import type { ResourceLibrary } from "@/domains/resource-libraries/resource-library.entity"
import type { ReviewCampaign } from "@/domains/review-campaigns/review-campaign.entity"
import type { ReviewCampaignAgentType } from "@/domains/review-campaigns/review-campaigns.types"
import type { User } from "@/domains/users/user.entity"

export interface JwtPayload {
  sub: string
  iss: string
  aud: string[]
  iat: number
  exp: number
  azp: string
  scope: string
}

export interface EndpointRequest {
  jwtPayload: JwtPayload
  user: User
  headers?: { authorization?: string }
  appInstallationId?: string
  appProjectId?: string
}

export interface EndpointRequestWithOrganizationId extends EndpointRequest {
  organizationId: string
}

export interface EndpointRequestWithOrganizationMembership
  extends EndpointRequestWithOrganizationId {
  organizationMembership: OrganizationMembershipContextModel
}

export interface EndpointRequestWithProject extends EndpointRequestWithOrganizationMembership {
  project: Project
  projectMembership: ProjectMembershipContextModel | undefined
}

export interface EndpointRequestWithProjectMembership extends EndpointRequestWithProject {
  memberProjectMembership: ProjectMembershipModel
}

export interface EndpointRequestWithAgent extends EndpointRequestWithProject {
  agent: Agent
}

export interface EndpointRequestWithAgentMembership extends EndpointRequestWithAgent {
  memberAgentMembership: AgentMembershipModel
}

export interface EndpointRequestWithDocument extends EndpointRequestWithProject {
  document: Document
}

export interface EndpointRequestWithDocumentTag extends EndpointRequestWithProject {
  documentTag: DocumentTag
}

export interface EndpointRequestWithResourceLibrary extends EndpointRequestWithProject {
  resourceLibrary: ResourceLibrary
}

export interface EndpointRequestWithAgentSession<
  T extends ConversationAgentSession | ExtractionAgentSession,
> extends EndpointRequestWithAgent {
  agentSession: T
}

/**
 * A request with a conversation session (the `agentSession` context on a conversation agent), for
 * code that may not import the session entity.
 */
export type EndpointRequestWithConversationAgentSession =
  EndpointRequestWithAgentSession<ConversationAgentSession>

/**
 * A request with an extraction session (the `agentSession` context on an extraction agent), for
 * code that may not import the session entity.
 */
export type EndpointRequestWithExtractionAgentSession =
  EndpointRequestWithAgentSession<ExtractionAgentSession>

/** A tester's session with its review campaign (the `agentSessionReviewCampaign` context). */
export interface EndpointRequestWithAgentSessionReviewCampaign<
  T extends ConversationAgentSession | ExtractionAgentSession,
> extends EndpointRequestWithAgentSession<T> {
  reviewCampaign: ReviewCampaign
}

export interface EndpointRequestWithEvaluationExtractionDataset extends EndpointRequestWithProject {
  evaluationExtractionDataset: EvaluationExtractionDataset
}

export interface EndpointRequestWithEvaluationExtractionDatasetDocument
  extends EndpointRequestWithProject {
  evaluationExtractionDatasetDocument: EvaluationExtractionDatasetDocument
}

export interface EndpointRequestWithEvaluationConversationDataset
  extends EndpointRequestWithProject {
  evaluationConversationDataset: EvaluationConversationDataset
}

export interface EndpointRequestWithEvaluationConversationRun extends EndpointRequestWithProject {
  evaluationConversationRun: EvaluationConversationRun
}

/** A conversation run series with its version and its runs in position order. */
export interface EndpointRequestWithEvaluationConversationRunSeries
  extends EndpointRequestWithProject {
  evaluationConversationRunSeries: EvaluationConversationRunSeries
}

/** An extraction run series with its version and its runs in position order. */
export interface EndpointRequestWithEvaluationExtractionRunSeries
  extends EndpointRequestWithProject {
  evaluationExtractionRunSeries: EvaluationExtractionRunSeries
}

export interface EndpointRequestWithEvaluationExtractionRun extends EndpointRequestWithProject {
  evaluationExtractionRun: EvaluationExtractionRun
}

export interface EndpointRequestWithAgentCsvExtractionRun extends EndpointRequestWithProject {
  agentCsvExtractionRun: AgentCsvExtractionRun
}

export interface EndpointRequestWithReviewCampaign extends EndpointRequestWithProject {
  reviewCampaign: ReviewCampaign
}

export interface EndpointRequestWithAgentSessionInCampaign extends EndpointRequestWithProject {
  reviewCampaign: ReviewCampaign
  agentSessionInCampaign: {
    sessionId: string
    agentType: ReviewCampaignAgentType
    userId: string
  }
}

export interface EndpointRequestWithMcpServer extends EndpointRequestWithProject {
  mcpServer: McpServer
}
