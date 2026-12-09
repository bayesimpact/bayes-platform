import { randomUUID } from "node:crypto"
import { Factory } from "fishery"
import type { RequiredScopeTransientParams } from "@/common/entities/connect-required-fields"
import type { Agent } from "@/domains/agents/agent.entity"
import { AGENT_DEFAULT_MODELS } from "@/domains/agents/settings/agent-models.service"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import type { EvaluationConversationDataset } from "../datasets/evaluation-conversation-dataset.entity"
import type { EvaluationConversationRunSeries } from "./evaluation-conversation-run-series.entity"

type EvaluationConversationRunSeriesTransientParams = RequiredScopeTransientParams & {
  agent: Agent
  agentSettings: AgentSettings
  evaluationConversationDataset: EvaluationConversationDataset
}

class EvaluationConversationRunSeriesFactory extends Factory<
  EvaluationConversationRunSeries,
  EvaluationConversationRunSeriesTransientParams
> {}

export const evaluationConversationRunSeriesFactory = EvaluationConversationRunSeriesFactory.define(
  ({ params, transientParams }) => {
    if (!transientParams.organization) {
      throw new Error("organization transient is required")
    }
    if (!transientParams.project) {
      throw new Error("project transient is required")
    }
    if (!transientParams.agent) {
      throw new Error("agent transient is required")
    }
    if (!transientParams.agentSettings) {
      throw new Error("agentSettings transient is required")
    }
    if (!transientParams.evaluationConversationDataset) {
      throw new Error("evaluationConversationDataset transient is required")
    }

    const now = new Date()
    return {
      id: params.id || randomUUID(),
      evaluationConversationDatasetId: transientParams.evaluationConversationDataset.id,
      evaluationConversationDataset: transientParams.evaluationConversationDataset,
      evaluationConversationDatasetSubsetId: params.evaluationConversationDatasetSubsetId ?? null,
      agentId: transientParams.agent.id,
      agent: transientParams.agent,
      agentSettingsId: transientParams.agentSettings.id,
      agentSettings: transientParams.agentSettings,
      repetitions: params.repetitions ?? 3,
      recordLimit: params.recordLimit ?? null,
      judgeModel: params.judgeModel ?? AGENT_DEFAULT_MODELS.judge,
      judgeInstructions: params.judgeInstructions ?? null,
      judgeInstructionId: params.judgeInstructionId ?? null,
      description: params.description ?? null,
      createdById: params.createdById ?? null,
      datasetRecordIds: params.datasetRecordIds ?? [],
      organizationId: transientParams.organization.id,
      projectId: transientParams.project.id,
      runs: params.runs || [],
      createdAt: params.createdAt || now,
      updatedAt: params.updatedAt || now,
      deletedAt: params.deletedAt ?? null,
    } satisfies EvaluationConversationRunSeries
  },
)
