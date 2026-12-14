import type { AgentMessageFeedback } from "./agent-message-feedback.models"

export interface IAgentMessageFeedbackSpi {
  getAll(params: {
    organizationId: string
    projectId: string
    agentId: string
  }): Promise<AgentMessageFeedback[]>
}
