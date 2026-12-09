import { AgentModel } from "@bayes-platform/api-contracts"
import { NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import type { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"

export type AgentVersion = Awaited<ReturnType<AgentSettingsService["getProduction"]>>

const AGENT_MODELS: readonly string[] = Object.values(AgentModel)

/** Whether a judge model the app sent is one the API knows. */
export function isAgentModel(model: string): model is AgentModel {
  return AGENT_MODELS.includes(model)
}

/**
 * The version a conversation run, or each run of a series, pins: the requested one, or the one in
 * production. A draft is refused, since it still changes under the run.
 */
export async function resolveRunAgentVersion({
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
