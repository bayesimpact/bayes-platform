import { useLingui } from "@lingui/react/macro"
import { useState } from "react"
import type { CampaignAgent } from "../campaign-agents"
import {
  CAMPAIGNS_TAB,
  hasCommandTabs,
  openedProjectOf,
  openedTabOf,
  organizationsOf,
  RECENT_TAB,
} from "../command-center"
import type { EvaluationAgent, EvaluationProjectAgents } from "../evaluation-agents"

/**
 * A tab of the command center: a project, with how many agents it holds, the recent agents, or
 * the agents of the person's campaigns.
 */
export type CommandCenterTab = { id: string; name: string; agentCount?: number }

/**
 * The tabs of the command center and the one it shows. It has tabs with two or more to show: the
 * agents opened last come first, once there are two, and the list opens on them; then a tab per
 * project; then the tab of the agents the person reaches only through their campaigns, which the
 * list opens on while one of them is on screen. With several organizations, the tabs of the
 * projects are those of one organization at a time, the one of the agent on screen first: the
 * person picks another, and its first project shows. The recent agents and the campaigns keep
 * their tabs whatever the organization. The hook also holds the line of the list the keys are
 * on: what a tab shows replaces the list, so its first line takes them.
 */
export function useCommandCenterTabs({
  groups,
  campaignAgents,
  recentAgents,
  currentAgentId,
}: {
  groups: EvaluationProjectAgents[]
  campaignAgents: CampaignAgent[]
  recentAgents: EvaluationAgent[]
  currentAgentId: string | undefined
}) {
  const { t } = useLingui()
  const [pickedTab, setPickedTab] = useState<string | undefined>(undefined)
  const [pickedOrganizationId, setPickedOrganizationId] = useState<string | undefined>(undefined)
  const [highlighted, setHighlighted] = useState("")
  const organizations = organizationsOf(groups.map((group) => group.project))
  const openedProject = openedProjectOf(groups, currentAgentId)
  const shownOrganizationId = pickedOrganizationId ?? openedProject?.organization.id
  const organizationGroups =
    organizations.length > 1
      ? groups.filter((group) => group.project.organization.id === shownOrganizationId)
      : groups
  const hasTabs = hasCommandTabs(groups, campaignAgents)
  // The agent on screen alone is no list of recent ones.
  const hasRecentTab = hasTabs && recentAgents.length > 1
  const recentName = t({ message: "Recent", comment: "The agents the person opened last" })
  const campaignsName = t({
    message: "Your campaigns",
    comment:
      "The section of the agents the person reaches through the campaigns they test or review",
  })
  const tabs: CommandCenterTab[] = hasTabs
    ? [
        ...(hasRecentTab ? [{ id: RECENT_TAB, name: recentName }] : []),
        ...organizationGroups.map((group) => ({
          id: group.project.id,
          name: group.project.name,
          agentCount: group.agents.length,
        })),
        ...(campaignAgents.length > 0
          ? [{ id: CAMPAIGNS_TAB, name: campaignsName, agentCount: campaignAgents.length }]
          : []),
      ]
    : []
  return {
    tabs,
    shownTab:
      pickedTab ?? openedTabOf(groups, campaignAgents, { agentId: currentAgentId, hasRecentTab }),
    /**
     * The project the command center opened on, the one of the agent on screen else the first:
     * what a search lists first from a tab that is no project.
     */
    openedProjectId: openedProject?.id,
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
      setPickedTab(
        groups.find((group) => group.project.organization.id === organizationId)?.project.id,
      )
      setHighlighted("")
    },
    /** The names of the two tabs that are no project, which head their group in a list with no tab. */
    recentName,
    campaignsName,
    /** The value of the line the keys are on, which the list reads and writes. */
    highlighted,
    setHighlighted,
  }
}
