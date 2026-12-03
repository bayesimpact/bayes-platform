import {
  AGENT_ANALYTICS_READ_PERMISSION,
  AGENT_EMBED_FEATURE_FLAG,
  AGENT_MEMBER_DELETE_PERMISSION,
  AGENT_MEMBER_INVITE_PERMISSION,
  AGENT_MEMBER_READ_PERMISSION,
  AGENT_MEMBER_UPDATE_PERMISSION,
  AGENT_UPDATE_PERMISSION,
  PROJECT_ANALYTICS_FEATURE_FLAG,
  PROMPT_VARIABLES_FEATURE_FLAG,
  type ProjectAgentOutputDto,
  SOURCES_TOOL_FEATURE_FLAG,
} from "@bayes-platform/studio-contracts"
import { notFound } from "@tanstack/react-router"
import type { StudioProject } from "./studio-projects"

/** An agent whose Studio the person can open, with its project and organization. */
export type StudioAgent = Pick<ProjectAgentOutputDto, "id" | "name" | "type"> & {
  project: StudioProject
  /**
   * The message a playground conversation opens with: the greeting of the settings the
   * playground runs, the draft first, then the newest saved ones. `null` when they have none.
   */
  greetingMessage: string | null
  /** The number of the draft of its settings, or `null` while it has none. */
  draftRevision: number | null
  /** The number of its version in production, or `null` for an agent never saved. */
  productionRevision: number | null
  /** The name its author gave the version in production, or `null` when it has none. */
  productionName: string | null
  /** What its author said the version in production changes, or `null` when they said nothing. */
  productionDescription: string | null
  /** Whether a version of the agent is in production: `false` for an agent never saved. */
  isPublished: boolean
  /** The permission keys the person holds on the agent. */
  permissions: string[]
}

/** A page made for another type of agent is not found: its URL may name any agent. */
export function requireAgentType(agent: StudioAgent, type: StudioAgent["type"]): void {
  if (agent.type !== type) throw notFound()
}

/** Whether the person may change the agent's settings: its managers do. */
export const canUpdateAgent = (agent: StudioAgent): boolean =>
  agent.permissions.includes(AGENT_UPDATE_PERMISSION)

/**
 * What the person may do with the members of the agent, from the permissions they hold on it:
 * a project's role gives none of them.
 */
export const agentMemberAccessOf = (agent: StudioAgent) => ({
  canRead: agent.permissions.includes(AGENT_MEMBER_READ_PERMISSION),
  canInvite: agent.permissions.includes(AGENT_MEMBER_INVITE_PERMISSION),
  canUpdateRoles: agent.permissions.includes(AGENT_MEMBER_UPDATE_PERMISSION),
  canRemove: agent.permissions.includes(AGENT_MEMBER_DELETE_PERMISSION),
})

/**
 * Whether the agent shows its analytics, as the Studio of apps/web decides: a conversation
 * agent of a project with the `project-analytics` feature, to a person who may read them.
 */
export const hasAgentAnalytics = (agent: StudioAgent): boolean =>
  agent.type === "conversation" &&
  agent.project.featureFlags.includes(PROJECT_ANALYTICS_FEATURE_FLAG) &&
  agent.permissions.includes(AGENT_ANALYTICS_READ_PERMISSION)

/**
 * Whether the agent is embedded outside the platform from the Studio, as the editor of
 * apps/web decides: a conversation agent of a project with the `agent-embed` feature.
 */
export const hasAgentEmbed = (agent: StudioAgent): boolean =>
  agent.type === "conversation" && agent.project.featureFlags.includes(AGENT_EMBED_FEATURE_FLAG)

/** Whether the agent's project shows the sources a reply relied on (its `sources-tool` feature). */
export const hasSourcesTool = (agent: StudioAgent): boolean =>
  agent.project.featureFlags.includes(SOURCES_TOOL_FEATURE_FLAG)

/**
 * Whether the playground of the agent's project asks the values of its `{{variables}}` (its
 * `agent-prompt-variables` feature), as the Studio of apps/web does.
 */
export const hasPromptVariables = (agent: StudioAgent): boolean =>
  agent.project.featureFlags.includes(PROMPT_VARIABLES_FEATURE_FLAG)

/** The greeting of the settings the playground runs for an agent. */
function playgroundGreetingOf(agent: ProjectAgentOutputDto): string | null {
  const revision = agent.draftRevision ?? agent.latestSavedRevision ?? agent.currentRevision
  return revision?.greetingMessage?.trim() || null
}

/** The agents of a project, in the order the menu shows them. */
export type StudioProjectAgents = {
  project: StudioProject
  agents: StudioAgent[]
}

/**
 * What the app holds for the person: the projects whose Studio they can open, and their agents
 * grouped by project, without the projects that have none.
 */
export type StudioWorkspace = {
  projects: StudioProject[]
  groups: StudioProjectAgents[]
}

/**
 * The projects the app opens for the person that have no agent yet, in the workspace's order:
 * each has a page of its own, where its first agent is created.
 */
export function listEmptyStudioProjects({ projects, groups }: StudioWorkspace): StudioProject[] {
  const projectIdsWithAgents = new Set(groups.map((group) => group.project.id))
  return projects.filter((project) => !projectIdsWithAgents.has(project.id))
}

/**
 * The agents of every project, grouped by project in the order of `listStudioProjects`, with
 * the agents in the API's order. A project with no agent is left out.
 */
export function groupStudioAgents(
  projects: StudioProject[],
  agentsOfProjects: ProjectAgentOutputDto[][],
): StudioProjectAgents[] {
  return projects.flatMap((project, index) => {
    const agents = (agentsOfProjects[index] ?? []).map((agent) => ({
      id: agent.id,
      name: agent.name,
      type: agent.type,
      project,
      greetingMessage: playgroundGreetingOf(agent),
      draftRevision: agent.draftRevision?.number ?? null,
      productionRevision: agent.currentRevision?.number ?? null,
      productionName: agent.currentRevision?.name?.trim() || null,
      productionDescription: agent.currentRevision?.description?.trim() || null,
      isPublished: agent.currentRevision !== undefined,
      permissions: agent.permissions,
    }))
    return agents.length > 0 ? [{ project, agents }] : []
  })
}

/** Every agent of the groups, in the menu's order. */
export function flattenStudioAgents(groups: StudioProjectAgents[]): StudioAgent[] {
  return groups.flatMap((group) => group.agents)
}

/**
 * The agent the app opens on: the last one the person opened, when it is still theirs, else the
 * first one of the menu. `null` when the person has no agent.
 */
export function chooseDefaultAgent(
  agents: StudioAgent[],
  lastAgentId: string | null,
): StudioAgent | null {
  return agents.find((agent) => agent.id === lastAgentId) ?? agents[0] ?? null
}
