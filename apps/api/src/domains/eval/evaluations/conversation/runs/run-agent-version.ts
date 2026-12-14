import { AgentModel } from "@bayes-platform/api-contracts"
import { NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import type { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"
import type { EvaluationJudgeInstructionsService } from "@/domains/evaluations/conversation/judge-instructions/evaluation-judge-instructions.service"

type AgentVersion = Awaited<ReturnType<AgentSettingsService["getProduction"]>>

type JudgeInstruction = Awaited<ReturnType<EvaluationJudgeInstructionsService["getInstruction"]>>

/** What a conversation run, or each run of a series, starts from once the checks passed. */
export type ConversationRunStart = {
  /** The version the run pins. */
  agentSettings: AgentVersion
  judgeModel: AgentModel
  /** The saved instructions the person started from: none when they wrote their own. */
  startedFrom: JudgeInstruction | null
}

const AGENT_MODELS: readonly string[] = Object.values(AgentModel)

/** Whether a judge model the app sent is one the API knows. */
function isAgentModel(model: string): model is AgentModel {
  return AGENT_MODELS.includes(model)
}

/**
 * The checks of a conversation run's start, which a series makes once for all its runs: the judge
 * model, the version the run pins, and the saved instructions the person started from. Nothing is
 * written.
 */
export async function resolveConversationRunStart({
  connectScope,
  payload,
  agentSettingsService,
  judgeInstructionsService,
}: {
  connectScope: RequiredConnectScope
  payload: {
    agentId: string
    agentSettingsRevision: number | null
    judgeModel: string
    judgeInstructionId: string | null
  }
  agentSettingsService: AgentSettingsService
  judgeInstructionsService: EvaluationJudgeInstructionsService
}): Promise<ConversationRunStart> {
  const { judgeModel } = payload
  // A known judge model must be available to the project. An unknown one is refused with a 422
  // after the version is resolved, where the service refused it before.
  if (isAgentModel(judgeModel))
    await agentSettingsService.assertModelAvailable({ connectScope, model: judgeModel })
  const agentSettings = await resolveRunAgentVersion({
    agentSettingsService,
    connectScope,
    agentId: payload.agentId,
    agentSettingsRevision: payload.agentSettingsRevision,
  })
  if (!isAgentModel(judgeModel))
    throw new UnprocessableEntityException(`Invalid judge model: ${judgeModel}`)
  // Saved instructions of another project, or that do not exist, are refused before the run.
  const startedFrom =
    payload.judgeInstructionId === null
      ? null
      : await judgeInstructionsService.getInstruction(connectScope, payload.judgeInstructionId)
  return { agentSettings, judgeModel, startedFrom }
}

/**
 * The version a run pins: the requested one, or the one in production. A draft is refused, since
 * it still changes under the run.
 */
async function resolveRunAgentVersion({
  agentSettingsService,
  connectScope,
  agentId,
  agentSettingsRevision,
}: {
  agentSettingsService: AgentSettingsService
  connectScope: RequiredConnectScope
  agentId: string
  agentSettingsRevision: number | null
}): Promise<AgentVersion> {
  if (agentSettingsRevision === null) {
    return agentSettingsService.getProduction({ connectScope, agentId })
  }
  const agentSettings = await agentSettingsService.get({
    connectScope,
    agentId,
    revision: agentSettingsRevision,
  })
  if (!agentSettings) {
    throw new NotFoundException(
      `Revision ${agentSettingsRevision} not found for agent with id ${agentId}`,
    )
  }
  if (agentSettings.isDraft) {
    throw new UnprocessableEntityException(
      `Revision ${agentSettingsRevision} is a draft and cannot be evaluated`,
    )
  }
  return agentSettings
}
