import {
  AGENT_SESSION_CREATE_PERMISSIONS,
  type AgentTypeDto,
  type ConversationDocumentTagFilterDto,
  type ProjectAgentOutputDto,
  SOURCES_TOOL_FEATURE_FLAG,
} from "@bayes-platform/desk-contracts"
import { notFound } from "@tanstack/react-router"
import type { DeskProject } from "./desk-projects"

/** An agent the person can use in the Desk, with its project and organization. */
export type DeskAgent = Pick<ProjectAgentOutputDto, "id" | "name" | "type"> & {
  project: DeskProject
  /** The message a new conversation opens with, when the agent has one. */
  greetingMessage: string | null
  /** The tags a new conversation may narrow its search to, when the agent's settings allow it. */
  documentTagFilter: ConversationDocumentTagFilterDto | null
}

/** A page made for another type of agent is not found: its URL may name any agent. */
export function requireAgentType(agent: DeskAgent, type: AgentTypeDto): void {
  if (agent.type !== type) throw notFound()
}

/** Whether the agent's project shows the sources a reply relied on (its `sources-tool` feature). */
export const hasSourcesTool = (agent: DeskAgent): boolean =>
  agent.project.featureFlags.includes(SOURCES_TOOL_FEATURE_FLAG)

/** The agents of a project, in the order the menu shows them. */
export type DeskProjectAgents = {
  project: DeskProject
  agents: DeskAgent[]
}

/**
 * Whether the person may open a session with the agent. The API lists every agent they can read,
 * such as the ones a project evaluator reads with no role on them, where a session is refused.
 */
const canOpenSession = (agent: ProjectAgentOutputDto): boolean =>
  agent.permissions.includes(AGENT_SESSION_CREATE_PERMISSIONS[agent.type])

/**
 * The agents of every Desk project the person may open a session with, grouped by project in the
 * order of `listDeskProjects`, with the agents in the API's order (by name). A project with no
 * such agent is left out.
 */
export function groupDeskAgents(
  projects: DeskProject[],
  agentsOfProjects: ProjectAgentOutputDto[][],
): DeskProjectAgents[] {
  return projects.flatMap((project, index) => {
    const agents = (agentsOfProjects[index] ?? []).filter(canOpenSession).map((agent) => ({
      id: agent.id,
      name: agent.name,
      type: agent.type,
      project,
      greetingMessage: agent.currentRevision.greetingMessage?.trim() || null,
      documentTagFilter: agent.documentTagFilter,
    }))
    return agents.length > 0 ? [{ project, agents }] : []
  })
}

/** Every agent of the groups, in the menu's order. */
export function flattenDeskAgents(groups: DeskProjectAgents[]): DeskAgent[] {
  return groups.flatMap((group) => group.agents)
}

/**
 * The agent the Desk opens on: the last one the person opened, when it is still theirs, else the
 * first one of the menu. `null` when the person has no agent.
 */
export function chooseDefaultAgent(
  agents: DeskAgent[],
  lastAgentId: string | null,
): DeskAgent | null {
  return agents.find((agent) => agent.id === lastAgentId) ?? agents[0] ?? null
}
