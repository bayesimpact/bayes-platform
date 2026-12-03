import {
  type AgentTypeDto,
  agentTypeSchema,
  type MyOrganizationOutputDto,
} from "@bayes-platform/studio-contracts"
import { withRecentAgent } from "./recent-agents"
import type { StudioAgent, StudioProjectAgents } from "./studio-agents"
import type { StudioProject } from "./studio-projects"

/**
 * The score cmdk gives a line for a search: 1 when its names hold every word of the search, in
 * any order, else 0. "billing reader" finds the Invoice Reader of the Billing project. A fuzzy
 * match would also find names that only hold the letters, which reads as noise in a list of
 * names.
 */
export function matchScoreOf(names: string[], search: string): 1 | 0 {
  const text = names.join(" ").toLocaleLowerCase()
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean)
  return words.every((word) => text.includes(word)) ? 1 : 0
}

/** The names a search matches on the line of an agent: its own, its project's and its organization's. */
export function agentKeywordsOf(agent: StudioAgent): string[] {
  return [agent.name, agent.project.name, agent.project.organization.name]
}

/** How a section of the command center's list sets its heading. */
export const COMMAND_GROUP_CLASSES = "**:[[cmdk-group-heading]]:px-3 **:[[cmdk-group-heading]]:pt-3"

/** The agents of one type in one project, as the command center lists them together. */
export type CommandSection = {
  key: string
  project: StudioProject
  type: AgentTypeDto
  agents: StudioAgent[]
}

/**
 * One section per project and type, in the order of the contracts: a search that leaves no agent
 * of a type in a project hides that section alone.
 */
export function commandSectionsOf(groups: StudioProjectAgents[]): CommandSection[] {
  return groups.flatMap(({ project, agents }) =>
    agentTypeSchema.options.flatMap((type) => {
      const agentsOfType = agents.filter((agent) => agent.type === type)
      if (agentsOfType.length === 0) return []
      return [{ key: `${project.id}-${type}`, project, type, agents: agentsOfType }]
    }),
  )
}

/** The sections of a project first, then the others in their order: what a search lists. */
export function sectionsFromProject(
  sections: CommandSection[],
  projectId: string | undefined,
): CommandSection[] {
  return [
    ...sections.filter((section) => section.project.id === projectId),
    ...sections.filter((section) => section.project.id !== projectId),
  ]
}

/**
 * The agents the person opened last, the newest first, among those they still hold. The one on
 * screen is the newest, so it comes first, whatever the device remembers.
 */
export function recentAgentsOf(
  recentAgentIds: string[],
  agents: StudioAgent[],
  currentAgentId: string | undefined,
): StudioAgent[] {
  const agentIds = currentAgentId ? withRecentAgent(recentAgentIds, currentAgentId) : recentAgentIds
  return agentIds.flatMap((agentId) => agents.find((agent) => agent.id === agentId) ?? [])
}

/** The organizations of the projects, each once, in the order of the projects. */
export function organizationsOf(projects: StudioProject[]): MyOrganizationOutputDto[] {
  const organizations = new Map(
    projects.map((project) => [project.organization.id, project.organization]),
  )
  return [...organizations.values()]
}

/** The start of the row of the tabs, where the choice of the organization stands. */
export const ROW_START = "row-start"

/** The end of the row of the tabs, where the button that creates a project stands. */
export const ROW_END = "row-end"

/**
 * The tab one step to the right or to the left of the shown one, around the ends: the first
 * one going right from none, the last one going left.
 */
export function tabBeside(
  tabIds: string[],
  shownTab: string | undefined,
  step: 1 | -1,
): string | undefined {
  const index = shownTab === undefined ? -1 : tabIds.indexOf(shownTab)
  if (index === -1) return step === 1 ? tabIds[0] : tabIds.at(-1)
  return tabIds[(index + step + tabIds.length) % tabIds.length]
}

/** The tab a digit names, the first one for 1: none for another key, or past the last tab. */
export function tabOfDigit(tabIds: string[], key: string): string | undefined {
  return /^[1-9]$/.test(key) ? tabIds[Number(key) - 1] : undefined
}

/**
 * The project the command center opens on: the one of the agent on screen, else the project
 * whose page shows, else the first one.
 */
export function openedProjectIdOf(
  projects: StudioProject[],
  agents: StudioAgent[],
  current: { agentId: string | undefined; projectId: string | undefined },
): string | undefined {
  const ofAgent = agents.find((agent) => agent.id === current.agentId)?.project.id
  const ofPage = projects.find((project) => project.id === current.projectId)?.id
  return ofAgent ?? ofPage ?? projects[0]?.id
}
