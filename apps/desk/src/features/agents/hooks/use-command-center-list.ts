import { useLingui } from "@lingui/react/macro"
import { type KeyboardEvent, type RefObject, useState } from "react"
import { commandSectionsOf, recentAgentsOf, sectionsFromProject } from "../command-center"
import { focusRowEnd, isRowStart, keyStopOf } from "../command-center-row"
import { type DeskProjectAgents, flattenDeskAgents } from "../desk-agents"
import type { DeskProject } from "../desk-projects"
import { RECENT_AGENTS_MAX, readRecentAgentIds } from "../recent-agents"
import { RECENT_NAME, RECENT_TAB, useCommandCenterTabs } from "./use-command-center-tabs"

/**
 * What the list of the command center shows, and the keys it takes (`AgentCommandSearch`): the
 * search, the tabs, the agents opened last and the sections of the agents. With several
 * projects, the list holds the shown tab's agents; a search looks in every project, the shown
 * one first, or the one the command center opened on while the agents opened last show. With
 * one project, the agents opened last head the list once there are more agents than these few.
 */
export function useCommandCenterList({
  groups,
  currentAgentId,
  searchRef,
}: {
  groups: DeskProjectAgents[]
  currentAgentId: string
  /** The search, which takes the focus back once the person picked a tab. */
  searchRef: RefObject<HTMLInputElement | null>
}) {
  const { t, i18n } = useLingui()
  const [search, setSearch] = useState("")
  // Read once as the dialog opens: the agent it opens next joins them for the next time.
  const [recentAgentIds] = useState(readRecentAgentIds)
  const agents = flattenDeskAgents(groups)
  const hasSeveralProjects = groups.length > 1
  const isSearching = search.trim() !== ""
  const isByTab = hasSeveralProjects && !isSearching
  const recentAgents = recentAgentsOf(recentAgentIds, agents, currentAgentId)
  const { tabs, shownTab, openedProjectId, organizations, shownOrganizationId, ...pick } =
    useCommandCenterTabs({ groups, recentAgents, currentAgentId })
  const hasSeveralOrganizations = organizations.length > 1
  const isShowingRecent = isByTab && shownTab === RECENT_TAB
  const sections = commandSectionsOf(groups)
  // A search starts from the shown project, or from the one the command center opened on while
  // the shown tab is no project.
  const firstProjectId = shownTab === RECENT_TAB ? openedProjectId : shownTab
  const shownSections = isShowingRecent
    ? []
    : isByTab
      ? sections.filter((section) => section.project.id === shownTab)
      : sectionsFromProject(sections, firstProjectId)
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

  return {
    search,
    setSearch,
    tabs,
    /** The tab whose agents the list holds: none while a search looks everywhere. */
    shownTab: isSearching ? undefined : shownTab,
    showTab,
    /** The organizations of the person's projects, a choice when there are several. */
    organizations: hasSeveralOrganizations ? organizations : undefined,
    shownOrganizationId,
    showOrganization: (organizationId: string) => {
      pick.showOrganization(organizationId)
      setSearch("")
    },
    highlighted: pick.highlighted,
    setHighlighted: pick.setHighlighted,
    /** The agents opened last, when the list shows them. */
    recentAgents: hasRecentGroup ? recentAgents : [],
    /** The heading of the agents opened last: none when their tab names them. */
    recentHeading: isShowingRecent ? undefined : i18n._(RECENT_NAME),
    /** The sections of the agents, by project and type. */
    sections: shownSections,
    /** Whether the list mixes projects, so a section names its own. */
    isNamingPlaces: hasSeveralProjects && isSearching,
    hasSeveralProjects,
    /** A project as the list names it: with its organization when the person has several. */
    placeOf: (project: DeskProject) => {
      const projectName = project.name
      const organizationName = project.organization.name
      return hasSeveralOrganizations
        ? t({
            message: `${projectName} · ${organizationName}`,
            comment:
              "A project and its organization, above its agents in the list that switches agent",
          })
        : projectName
    },
    /**
     * The keys of the row of the tabs, from anywhere in the dialog (`keyStopOf`): Tab and
     * Shift+Tab go along the tabs and the control before them, in place of the move of the
     * focus, and a digit opens the tab of its rank.
     */
    handleKeyDown: (event: KeyboardEvent) => {
      const stop = keyStopOf(event, {
        tabIds: tabs.map((tab) => tab.id),
        shownTab,
        hasStart: hasSeveralOrganizations,
        isSearchEmpty: search === "",
      })
      if (stop === undefined) return
      event.preventDefault()
      if (isRowStart(stop)) focusRowEnd(event.currentTarget, stop)
      else showTab(stop)
    },
  }
}
