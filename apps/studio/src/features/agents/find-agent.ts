import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import {
  chooseDefaultAgent,
  flattenStudioAgents,
  type StudioAgent,
  type StudioProjectAgents,
} from "./studio-agents"

/** The agent of a URL, when the app holds it for the person and it sits in that project. */
export function findAgent(
  groups: StudioProjectAgents[],
  params: AgentParamsDto,
): StudioAgent | null {
  return (
    flattenStudioAgents(groups).find(
      (agent) =>
        agent.id === params.agentId &&
        agent.project.id === params.projectId &&
        agent.project.organization.id === params.organizationId,
    ) ?? null
  )
}

/** The agent a project's URL opens: the last one opened when it is in the project, else its first. */
export function findProjectDefaultAgent(
  groups: StudioProjectAgents[],
  params: Omit<AgentParamsDto, "agentId">,
  lastAgentId: string | null,
): StudioAgent | null {
  const group = groups.find(
    (candidate) =>
      candidate.project.id === params.projectId &&
      candidate.project.organization.id === params.organizationId,
  )
  return group ? chooseDefaultAgent(group.agents, lastAgentId) : null
}

/** The path params of an agent's pages. */
export function agentPathParams(agent: StudioAgent): AgentParamsDto {
  return {
    organizationId: agent.project.organization.id,
    projectId: agent.project.id,
    agentId: agent.id,
  }
}
