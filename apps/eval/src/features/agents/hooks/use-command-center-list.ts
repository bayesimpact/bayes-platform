import { useLingui } from "@lingui/react/macro"
import { type KeyboardEvent, type RefObject, useState } from "react"
import type { CampaignAgent } from "../campaign-agents"
import {
  CAMPAIGNS_TAB,
  commandSectionsOf,
  RECENT_TAB,
  recentAgentsOf,
  sectionsFromProject,
} from "../command-center"
import { focusRowEnd, isRowStart, keyStopOf } from "../command-center-row"
import { type EvaluationProjectAgents, flattenEvaluationAgents } from "../evaluation-agents"
import type { EvaluationProject } from "../evaluation-projects"
import { RECENT_AGENTS_MAX, readRecentAgentIds } from "../recent-agents"
import { useCommandCenterTabs } from "./use-command-center-tabs"

/**
 * What the list of the command center shows, from its search and its tabs: the sections of the
 * projects, the group of the agents opened last and the group of the campaigns, each with its
 * heading, and the keys of the row of the tabs. A search looks in every project and in the
 * campaigns, the shown tab first: from a tab that is no project, Recent or Your campaigns, the
 * project the command center opened on comes first.
 */
export function useCommandCenterList({
  groups,
  campaignAgents,
  currentAgentId,
  searchRef,
}: {
  groups: EvaluationProjectAgents[]
  campaignAgents: CampaignAgent[]
  currentAgentId: string | undefined
  /** The search, which takes the focus back once the person picked a tab. */
  searchRef: RefObject<HTMLInputElement | null>
}) {
  const { t } = useLingui()
  const [search, setSearch] = useState("")
  // Read once as the dialog opens: the agent it opens next joins them for the next time.
  const [recentAgentIds] = useState(readRecentAgentIds)
  const agents = flattenEvaluationAgents(groups)
  const recentAgents = recentAgentsOf(recentAgentIds, agents, currentAgentId)
  const { tabs, shownTab, openedProjectId, organizations, ...pick } = useCommandCenterTabs({
    groups,
    campaignAgents,
    recentAgents,
    currentAgentId,
  })
  const hasTabs = tabs.length > 0
  const hasSeveralOrganizations = organizations.length > 1
  const isSearching = search.trim() !== ""
  const isByTab = hasTabs && !isSearching
  const isShowingRecent = isByTab && shownTab === RECENT_TAB
  const isShowingCampaigns = shownTab === CAMPAIGNS_TAB
  /** A project as the list names it: with its organization when the person has several. */
  const placeOf = (project: EvaluationProject) => {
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
  // A search from a tab that is no project lists the project the command center opened on first.
  const firstProjectId = shownTab === RECENT_TAB || isShowingCampaigns ? openedProjectId : shownTab
  const shownSections = isShowingRecent
    ? []
    : isByTab
      ? sections.filter((section) => section.project.id === shownTab)
      : sectionsFromProject(sections, firstProjectId)
  // With no tab, the agents opened last head the list: with a handful of agents, they would
  // only repeat it.
  const hasRecentGroup =
    isShowingRecent ||
    (!hasTabs && !isSearching && recentAgents.length > 1 && agents.length > RECENT_AGENTS_MAX)

  const showTab = (tab: string) => {
    pick.showTab(tab)
    // Back to the search, where the arrows move in the list and a word searches: the person
    // picked a tab to choose in it.
    searchRef.current?.focus()
    // A tab shows what it holds: a search, which looks everywhere, gives way to it.
    setSearch("")
  }
  /**
   * The keys of the row of the tabs, from anywhere in the dialog (`keyStopOf`): Tab and Shift+Tab
   * go along the tabs and the control before them, in place of the move of the focus, and a
   * digit opens the tab of its rank.
   */
  const handleKeyDown = (event: KeyboardEvent) => {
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
  }

  return {
    search,
    setSearch,
    tabs,
    /** The tab whose agents the list shows: none while a search looks everywhere. */
    shownTab: isSearching ? undefined : shownTab,
    showTab,
    /** The organizations of the person's projects: a choice only when there are several. */
    organizations,
    hasSeveralOrganizations,
    shownOrganizationId: pick.shownOrganizationId,
    showOrganization: (organizationId: string) => {
      pick.showOrganization(organizationId)
      setSearch("")
    },
    handleKeyDown,
    /** The value of the line the keys are on, which the list reads and writes. */
    highlighted: pick.highlighted,
    setHighlighted: pick.setHighlighted,
    hasTabs,
    isSearching,
    placeOf,
    shownSections,
    /** The agents opened last, when they head the list or their tab shows. */
    recentAgents: hasRecentGroup ? recentAgents : [],
    // Its tab names it; with no tab, its heading does.
    recentHeading: isShowingRecent ? undefined : pick.recentName,
    /** The agents of the campaigns: their tab holds them, and so do a search and a list with no tab. */
    campaignAgents: !isByTab || isShowingCampaigns ? campaignAgents : [],
    // Its tab names it; a search and a list with no tab have its heading.
    campaignsHeading: isByTab ? undefined : pick.campaignsName,
    /** Whether the campaigns lead the list: a search lists what the shown tab holds first. */
    isCampaignsFirst: isShowingCampaigns,
  }
}
