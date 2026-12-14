import { useLingui } from "@lingui/react/macro"
import { type KeyboardEvent, useRef, useState } from "react"
import { commandSectionsOf, recentAgentsOf, sectionsFromProject } from "../command-center"
import { focusRowEnd, isRowEnd, keyStopOf } from "../command-center-row"
import { RECENT_AGENTS_MAX, readRecentAgentIds } from "../recent-agents"
import { flattenStudioAgents, type StudioProjectAgents } from "../studio-agents"
import { canCreateAgent, canCreateProject, type StudioProject } from "../studio-projects"
import { RECENT_TAB, useCommandCenterTabs } from "./use-command-center-tabs"

/**
 * What the list of the command center shows, and how its keys move: the search, the tabs and
 * the sections they choose, the recent agents, the projects with no agent, and the line that
 * creates one more agent. The component that calls it only renders what it returns.
 */
export function useCommandCenterList({
  groups,
  emptyProjects,
  currentAgentId,
  currentProjectId,
}: {
  groups: StudioProjectAgents[]
  emptyProjects: StudioProject[]
  currentAgentId: string | undefined
  currentProjectId: string | undefined
}) {
  const { t } = useLingui()
  const [search, setSearch] = useState("")
  const searchRef = useRef<HTMLInputElement>(null)
  // Read once as the dialog opens: the agent it opens next joins them for the next time.
  const [recentAgentIds] = useState(readRecentAgentIds)
  const agents = flattenStudioAgents(groups)
  const projects = [...groups.map((group) => group.project), ...emptyProjects]
  const hasSeveralProjects = projects.length > 1
  // A single agent and nowhere else to go: nothing to search for.
  const hasSearch = agents.length + emptyProjects.length > 1
  const isSearching = search.trim() !== ""
  const isByTab = hasSeveralProjects && !isSearching
  const recentAgents = recentAgentsOf(recentAgentIds, agents, currentAgentId)
  const { tabs, shownTab, openedProjectId, organizations, shownOrganizationId, ...pick } =
    useCommandCenterTabs({ projects, agents, recentAgents, currentAgentId, currentProjectId })
  const hasSeveralOrganizations = organizations.length > 1
  // A project is created in the organization the tabs are of, by a person who may.
  const organizationToCreateIn = organizations.find(
    (organization) => organization.id === shownOrganizationId && canCreateProject(organization),
  )
  const isShowingRecent = isByTab && shownTab === RECENT_TAB

  /** A project as the list names it: with its organization when the person has several. */
  const placeOf = (project: StudioProject) => {
    const projectName = project.name
    const organizationName = project.organization.name
    return hasSeveralOrganizations
      ? t({
          message: `${projectName} · ${organizationName}`,
          comment:
            "A project and its organization, above its agents in the list that switches agent",
        })
      : projectName
  }

  const sections = commandSectionsOf(groups)
  // A search lists the shown project first; from a tab of no project, such as Recent, the one
  // the command center opened on.
  const isProjectTab = projects.some((project) => project.id === shownTab)
  const shownSections = isByTab
    ? sections.filter((section) => section.project.id === shownTab)
    : sectionsFromProject(sections, isProjectTab ? shownTab : openedProjectId)
  // A project with no agent has its tab, which offers its first agent; a search lists it.
  const shownEmptyProject = isByTab
    ? emptyProjects.find((project) => project.id === shownTab)
    : undefined
  const listedEmptyProjects = isByTab ? [] : emptyProjects
  // The project whose agents the list shows, by its tab or as the only one: its last line
  // creates one more agent there, for a person who may. A search and the Recent tab mix the
  // projects.
  const listedProject =
    isSearching || isShowingRecent
      ? undefined
      : groups.find((group) => group.project.id === (isByTab ? shownTab : groups[0]?.project.id))
          ?.project
  const projectToCreateAgentIn =
    listedProject && canCreateAgent(listedProject) ? listedProject : undefined
  // With one project, the agents opened last head the list: with a handful of agents, they
  // would only repeat it.
  const hasRecentGroup =
    isShowingRecent ||
    (!hasSeveralProjects &&
      !isSearching &&
      recentAgents.length > 1 &&
      agents.length > RECENT_AGENTS_MAX)

  const showTab = (tab: string) => {
    pick.showTab(tab)
    // Back to the search, where the arrows move in the list and a word searches: the person
    // picked a tab to choose in it.
    searchRef.current?.focus()
    // A tab shows what it holds: a search, which looks everywhere, gives way to it.
    setSearch("")
  }
  const showOrganization = (organizationId: string) => {
    pick.showOrganization(organizationId)
    setSearch("")
  }
  /**
   * The keys of the row of the tabs, from anywhere in the dialog (`keyStopOf`): Tab and Shift+Tab
   * go along the tabs and the controls beside them, in place of the move of the focus, and a
   * digit opens the tab of its rank.
   */
  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const stop = keyStopOf(event, {
      tabIds: tabs.map((tab) => tab.id),
      shownTab,
      hasStart: hasSeveralOrganizations,
      hasEnd: organizationToCreateIn !== undefined,
      isSearchEmpty: search === "",
    })
    if (stop === undefined) return
    event.preventDefault()
    if (isRowEnd(stop)) focusRowEnd(event.currentTarget, stop)
    else showTab(stop)
  }

  return {
    search,
    setSearch,
    searchRef,
    hasSearch,
    isSearching,
    hasSeveralProjects,
    hasSeveralOrganizations,
    tabs,
    /** The tab whose agents the list shows: none while a search looks everywhere. */
    shownTab: isSearching ? undefined : shownTab,
    showTab,
    organizations,
    shownOrganizationId,
    showOrganization,
    organizationToCreateIn,
    /** The value of the line the keys are on, which the list reads and writes. */
    highlighted: pick.highlighted,
    setHighlighted: pick.setHighlighted,
    handleKeyDown,
    placeOf,
    recentAgents,
    hasRecentGroup,
    isShowingRecent,
    shownSections,
    projectToCreateAgentIn,
    shownEmptyProject,
    listedEmptyProjects,
  }
}
