import { msg } from "@lingui/core/macro"
import { useLingui } from "@lingui/react/macro"
import { useState } from "react"
import { openedProjectIdOf, organizationsOf } from "../command-center"
import type { StudioAgent } from "../studio-agents"
import type { StudioProject } from "../studio-projects"

/** The tab of the agents opened last, beside the tabs of the projects, which take their ids. */
export const RECENT_TAB = "recent"

/** The name of the agents opened last: their tab, or their heading with one project. */
export const RECENT_LABEL = msg({ message: "Recent", comment: "The agents the person opened last" })

/** A tab of the command center: a project, with how many agents it holds, or the recent agents. */
export type CommandCenterTab = { id: string; name: string; agentCount?: number }

/**
 * The tabs of the command center and the one it shows. A person with one project gets none.
 * With several, the agents opened last come first, once there are two, and the list opens on
 * them; then a tab per project. With several organizations, the tabs are the projects of one
 * organization at a time, the one of the agent on screen first: the person picks another, and
 * its first project shows. The hook also holds the line of the list the keys are on: what a
 * tab shows replaces the list, so its first line takes them.
 */
export function useCommandCenterTabs({
  projects,
  agents,
  recentAgents,
  currentAgentId,
  currentProjectId,
}: {
  projects: StudioProject[]
  agents: StudioAgent[]
  recentAgents: StudioAgent[]
  currentAgentId: string | undefined
  currentProjectId: string | undefined
}) {
  const { i18n } = useLingui()
  const [pickedTab, setPickedTab] = useState<string | undefined>(undefined)
  const [pickedOrganizationId, setPickedOrganizationId] = useState<string | undefined>(undefined)
  const [highlighted, setHighlighted] = useState("")
  const organizations = organizationsOf(projects)
  const openedProjectId = openedProjectIdOf(projects, agents, {
    agentId: currentAgentId,
    projectId: currentProjectId,
  })
  const shownOrganizationId =
    pickedOrganizationId ??
    projects.find((project) => project.id === openedProjectId)?.organization.id
  const organizationProjects =
    organizations.length > 1
      ? projects.filter((project) => project.organization.id === shownOrganizationId)
      : projects
  const hasTabs = projects.length > 1
  // The agent on screen alone is no list of recent ones.
  const hasRecentTab = hasTabs && recentAgents.length > 1
  const tabs: CommandCenterTab[] = hasTabs
    ? [
        ...(hasRecentTab ? [{ id: RECENT_TAB, name: i18n._(RECENT_LABEL) }] : []),
        ...organizationProjects.map((project) => ({
          id: project.id,
          name: project.name,
          agentCount: agents.filter((agent) => agent.project.id === project.id).length,
        })),
      ]
    : []
  return {
    tabs,
    shownTab: pickedTab ?? (hasRecentTab ? RECENT_TAB : openedProjectId),
    /** The project the command center opened on, which a search lists first from a tab of no project. */
    openedProjectId,
    showTab: (tab: string) => {
      setPickedTab(tab)
      // No line: the list takes the first of the lines the tab brings.
      setHighlighted("")
    },
    /** The organizations of the person's projects: a choice only when there are several. */
    organizations,
    shownOrganizationId,
    /** Shows the projects of an organization, the first one's agents first. */
    showOrganization: (organizationId: string) => {
      setPickedOrganizationId(organizationId)
      setPickedTab(projects.find((project) => project.organization.id === organizationId)?.id)
      setHighlighted("")
    },
    /** The value of the line the keys are on, which the list reads and writes. */
    highlighted,
    setHighlighted,
  }
}
