import {
  type AgentTypeDto,
  agentTypeSchema,
  type MyOrganizationOutputDto,
} from "@bayes-platform/eval-contracts"
import type { CampaignAgent } from "./campaign-agents"
import type { EvaluationAgent, EvaluationProjectAgents } from "./evaluation-agents"
import type { EvaluationProject } from "./evaluation-projects"
import { withRecentAgent } from "./recent-agents"

/**
 * cmdk's score of a line for a search: 1 when the line's names hold every word of the search, in
 * any order, else 0, which hides the line. "billing reader" finds the Invoice Reader of the
 * Billing project. A fuzzy match would also find names that only hold the letters, which reads as
 * noise in a list of names.
 */
export function matchScoreOf(names: string[], search: string): 1 | 0 {
  const text = names.join(" ").toLocaleLowerCase()
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean)
  return words.every((word) => text.includes(word)) ? 1 : 0
}

/** The names a search finds an agent of a project by: its own, its project's, its organization's. */
export function keywordsOf(agent: EvaluationAgent): string[] {
  return [agent.name, agent.project.name, agent.project.organization.name]
}

/** How a section of the command center's list sets its heading. */
export const COMMAND_GROUP_CLASSES = "**:[[cmdk-group-heading]]:px-3 **:[[cmdk-group-heading]]:pt-3"

/** The tab of the agents opened last, beside the tabs of the projects, which take their ids. */
export const RECENT_TAB = "recent"

/** The tab of the agents the person reaches only through the campaigns they test or review. */
export const CAMPAIGNS_TAB = "campaigns"

/** The agents of one type in one project, as the command center lists them together. */
export type CommandSection = {
  key: string
  project: EvaluationProject
  type: AgentTypeDto
  agents: EvaluationAgent[]
}

/**
 * One section per project and type, in the order of the contracts: a search that leaves no agent
 * of a type in a project hides that section alone.
 */
export function commandSectionsOf(groups: EvaluationProjectAgents[]): CommandSection[] {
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
 * The agents the person opened last, the newest first, among those of their projects. The one on
 * screen is the newest, so it comes first, whatever the device remembers. An agent reached only
 * through a campaign is never one of them: the device remembers the agents whose own pages opened.
 */
export function recentAgentsOf(
  recentAgentIds: string[],
  agents: EvaluationAgent[],
  currentAgentId: string | undefined,
): EvaluationAgent[] {
  // An agent on screen through a campaign alone would take the place of a remembered one.
  const isCurrentOfProject = agents.some((agent) => agent.id === currentAgentId)
  const agentIds =
    currentAgentId && isCurrentOfProject
      ? withRecentAgent(recentAgentIds, currentAgentId)
      : recentAgentIds
  return agentIds.flatMap((agentId) => agents.find((agent) => agent.id === agentId) ?? [])
}

/**
 * Whether the command center shows tabs: with two or more to show, one per project and one for
 * the agents of the person's campaigns. One project alone, or these agents alone, is a plain list.
 */
export function hasCommandTabs(
  groups: EvaluationProjectAgents[],
  campaignAgents: CampaignAgent[],
): boolean {
  return groups.length + (campaignAgents.length > 0 ? 1 : 0) > 1
}

/** The organizations of the projects, each once, in the order of the projects. */
export function organizationsOf(projects: EvaluationProject[]): MyOrganizationOutputDto[] {
  const organizations = new Map(
    projects.map((project) => [project.organization.id, project.organization]),
  )
  return [...organizations.values()]
}

/** The start of the row of the tabs, where the choice of the organization stands. */
export const ROW_START = "row-start"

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
 * The project the command center starts from: the one of the agent on screen, else the first
 * one. Its organization is the one whose projects the tabs are at first.
 */
export function openedProjectOf(
  groups: EvaluationProjectAgents[],
  currentAgentId: string | undefined,
): EvaluationProject | undefined {
  const groupOfAgent = groups.find((group) =>
    group.agents.some((agent) => agent.id === currentAgentId),
  )
  return (groupOfAgent ?? groups[0])?.project
}

/**
 * The tab the command center opens on: the tab of the campaigns when the agent on screen is one of
 * theirs, since no other tab holds it; else the agents opened last, once that tab shows; else the
 * project of the agent on screen, else the first project.
 */
export function openedTabOf(
  groups: EvaluationProjectAgents[],
  campaignAgents: CampaignAgent[],
  current: { agentId: string | undefined; hasRecentTab: boolean },
): string | undefined {
  if (campaignAgents.some((agent) => agent.id === current.agentId)) return CAMPAIGNS_TAB
  if (current.hasRecentTab) return RECENT_TAB
  return openedProjectOf(groups, current.agentId)?.id
}
