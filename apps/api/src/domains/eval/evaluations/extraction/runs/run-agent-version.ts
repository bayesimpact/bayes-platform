import { NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import type { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"

type AgentVersion = Awaited<ReturnType<AgentSettingsService["getProduction"]>>

/** The largest revision Postgres stores in an `int4`: a larger value would error at query time. */
const MAX_REVISION = 2147483647

/**
 * The version an extraction run pins, which a series resolves once for all its runs: the
 * requested one, or the one in production. The schema takes any whole number as a revision: the
 * range stays a check of the handler. An archived version and a draft are refused. Nothing is
 * written.
 */
export async function resolveExtractionRunAgentVersion({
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
  if (agentSettingsRevision < 1 || agentSettingsRevision > MAX_REVISION) {
    throw new UnprocessableEntityException("Settings version must be a positive integer")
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
  if (agentSettings.isArchived) {
    throw new UnprocessableEntityException(
      `Revision ${agentSettingsRevision} is archived and cannot be run`,
    )
  }
  // A run evaluates a saved version: a draft still changes under the run.
  if (agentSettings.isDraft) {
    throw new UnprocessableEntityException(
      `Revision ${agentSettingsRevision} is a draft and cannot be evaluated`,
    )
  }
  return agentSettings
}
