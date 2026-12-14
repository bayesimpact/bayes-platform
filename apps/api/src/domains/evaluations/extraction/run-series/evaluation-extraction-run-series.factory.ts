import { randomUUID } from "node:crypto"
import { Factory } from "fishery"
import type { RequiredScopeTransientParams } from "@/common/entities/connect-required-fields"
import type { Agent } from "@/domains/agents/agent.entity"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import type { EvaluationExtractionDataset } from "../datasets/evaluation-extraction-dataset.entity"
import type { EvaluationExtractionRunKeyMapping } from "../runs/evaluation-extraction-run.entity"
import type { EvaluationExtractionRunSeries } from "./evaluation-extraction-run-series.entity"

type EvaluationExtractionRunSeriesTransientParams = RequiredScopeTransientParams & {
  agent: Agent
  agentSettings: AgentSettings
  evaluationExtractionDataset: EvaluationExtractionDataset
}

class EvaluationExtractionRunSeriesFactory extends Factory<
  EvaluationExtractionRunSeries,
  EvaluationExtractionRunSeriesTransientParams
> {}

export const evaluationExtractionRunSeriesFactory = EvaluationExtractionRunSeriesFactory.define(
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
    if (!transientParams.evaluationExtractionDataset) {
      throw new Error("evaluationExtractionDataset transient is required")
    }

    const now = new Date()
    return {
      id: params.id || randomUUID(),
      evaluationExtractionDatasetId: transientParams.evaluationExtractionDataset.id,
      evaluationExtractionDataset: transientParams.evaluationExtractionDataset,
      agentId: transientParams.agent.id,
      agent: transientParams.agent,
      agentSettingsId: transientParams.agentSettings.id,
      agentSettings: transientParams.agentSettings,
      keyMapping: (params.keyMapping || []) as EvaluationExtractionRunKeyMapping,
      repetitions: params.repetitions ?? 3,
      recordLimit: params.recordLimit ?? null,
      description: params.description ?? null,
      createdById: params.createdById ?? null,
      datasetRecordIds: params.datasetRecordIds ?? [],
      organizationId: transientParams.organization.id,
      projectId: transientParams.project.id,
      runs: params.runs || [],
      createdAt: params.createdAt || now,
      updatedAt: params.updatedAt || now,
      deletedAt: params.deletedAt ?? null,
    } satisfies EvaluationExtractionRunSeries
  },
)
