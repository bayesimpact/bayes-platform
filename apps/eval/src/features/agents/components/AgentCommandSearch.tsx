import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandList,
} from "@bayes-platform/app-ui/components/command"
import { Kbd } from "@bayes-platform/app-ui/components/kbd"
import type { AgentTypeDto } from "@bayes-platform/eval-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { type KeyboardEvent, useRef, useState } from "react"
import { AgentTypeIcon } from "@/components/shared/AgentTypeIcon"
import { CommandSearchInput } from "@/components/shared/CommandSearchInput"
import type { CampaignAgent } from "../campaign-agents"
import {
  CAMPAIGNS_TAB,
  COMMAND_GROUP_CLASSES,
  commandSectionsOf,
  matchesEveryWord,
  RECENT_TAB,
  recentAgentsOf,
  sectionsFromProject,
  tabBeside,
  tabOfDigit,
} from "../command-center"
import {
  type EvaluationAgent,
  type EvaluationProjectAgents,
  flattenEvaluationAgents,
} from "../evaluation-agents"
import type { EvaluationProject } from "../evaluation-projects"
import { useCommandCenterTabs } from "../hooks/use-command-center-tabs"
import { RECENT_AGENTS_MAX, readRecentAgentIds } from "../recent-agents"
import { CommandCenterItem } from "./CommandCenterItem"
import { CommandCenterKeys } from "./CommandCenterKeys"
import { CommandCenterOrganizationMenu } from "./CommandCenterOrganizationMenu"
import { CommandCenterProjectTabs } from "./CommandCenterProjectTabs"

/** One section per type of agent, each named once rather than on every line. */
const AGENT_TYPE_SECTIONS = {
  conversation: msg`Conversation agents`,
  extraction: msg`Extraction agents`,
} satisfies Record<AgentTypeDto, MessageDescriptor>

export type AgentCommandSearchProps = {
  groups: EvaluationProjectAgents[]
  /** The agents the person reaches only through the campaigns they test or review. */
  campaignAgents: CampaignAgent[]
  /** The agent whose pages show, which the list marks. */
  currentAgentId: string | undefined
  onSelect: (agent: EvaluationAgent) => void
  onSelectCampaignAgent: (agent: CampaignAgent) => void
}

/**
 * The search and the list of the command center. With two tabs or more to show, tabs sit under
 * the search: first the agents the person opened last on this device, the one on screen first,
 * which the list opens on, then a tab per project, whose agents the list holds by type,
 * conversation agents first, then the tab of the agents of the person's campaigns. Tab goes one
 * tab to the right and Shift+Tab to the left, and a digit opens the tab of its rank while the
 * search is empty. A search looks in every project and in the campaigns, the shown tab first, on
 * the names of the agents, projects, organizations and campaigns. With several organizations,
 * the row of the tabs starts with the choice of the one whose projects they are, while a search,
 * the recent agents and the campaigns span them all. A person with one project and no such
 * campaign gets no tab: the agents opened last head the list, once there are more agents than
 * these few.
 */
export function AgentCommandSearch({
  groups,
  campaignAgents,
  currentAgentId,
  onSelect,
  onSelectCampaignAgent,
}: AgentCommandSearchProps) {
  const { t, i18n } = useLingui()
  const [search, setSearch] = useState("")
  const searchRef = useRef<HTMLInputElement>(null)
  // Read once as the dialog opens: the agent it opens next joins them for the next time.
  const [recentAgentIds] = useState(readRecentAgentIds)
  const agents = flattenEvaluationAgents(groups)
  const recentAgents = recentAgentsOf(recentAgentIds, agents, currentAgentId)
  const { tabs, shownTab, organizations, shownOrganizationId, ...pick } = useCommandCenterTabs({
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
  const shownSections = isByTab
    ? sections.filter((section) => section.project.id === shownTab)
    : sectionsFromProject(sections, shownTab)
  // With no tab, the agents opened last head the list: with a handful of agents, they would
  // only repeat it.
  const hasRecentGroup =
    isShowingRecent ||
    (!hasTabs && !isSearching && recentAgents.length > 1 && agents.length > RECENT_AGENTS_MAX)
  // The agents of the campaigns have their tab; a search and a list with no tab hold them too.
  const campaignGroup =
    campaignAgents.length > 0 && (!isByTab || shownTab === CAMPAIGNS_TAB) ? (
      <CommandGroup
        // Its tab names it; a search and a list with no tab have its heading.
        heading={isByTab ? undefined : pick.campaignsName}
        className={COMMAND_GROUP_CLASSES}
      >
        {campaignAgents.map((agent) => (
          <CommandCenterItem
            key={agent.id}
            value={agent.id}
            icon={<AgentTypeIcon type={agent.type} />}
            name={agent.name}
            keywords={[agent.name, agent.campaign.name]}
            isCurrent={agent.id === currentAgentId}
            onSelect={() => onSelectCampaignAgent(agent)}
          />
        ))}
      </CommandGroup>
    ) : null
  // A search lists what the shown tab holds first: the campaigns lead it from their own tab.
  const isCampaignsFirst = shownTab === CAMPAIGNS_TAB

  const showTab = (tab: string) => {
    pick.showTab(tab)
    // Back to the search, where the arrows move in the list and a word searches: the person
    // picked a tab to choose in it.
    searchRef.current?.focus()
    // A tab shows what it holds: a search, which looks everywhere, gives way to it.
    setSearch("")
  }
  /**
   * The keys that change tab from anywhere in the dialog: Tab to the right and Shift+Tab to the
   * left, in place of the move of the focus, which has nowhere else to go here; a digit for the
   * tab of its rank, while the search is empty, since a digit is also a letter of a search.
   */
  const handleKeyDown = (event: KeyboardEvent) => {
    if (!hasTabs || event.altKey || event.ctrlKey || event.metaKey) return
    const tabIds = tabs.map((tab) => tab.id)
    const digitTab = search === "" ? tabOfDigit(tabIds, event.key) : undefined
    const tab =
      event.key === "Tab" ? tabBeside(tabIds, shownTab, event.shiftKey ? -1 : 1) : digitTab
    if (tab === undefined) return
    event.preventDefault()
    showTab(tab)
  }

  return (
    <Command
      label={t`Search an agent`}
      className="rounded-none! p-0"
      value={pick.highlighted}
      onValueChange={pick.setHighlighted}
      onKeyDown={handleKeyDown}
      // A line's value is an id, which a search must not match: only its names do.
      filter={(_value, typed, names = []) => matchesEveryWord(names, typed)}
    >
      <CommandSearchInput
        ref={searchRef}
        value={search}
        onValueChange={setSearch}
        placeholder={t`Search an agent or a workspace…`}
        end={
          <Kbd className="hidden sm:inline-flex">
            {t({ message: "Esc", comment: "The Escape key of a keyboard" })}
          </Kbd>
        }
      />
      {hasTabs ? (
        <CommandCenterProjectTabs
          tabs={tabs}
          shownTab={isSearching ? undefined : shownTab}
          onShow={showTab}
          start={
            hasSeveralOrganizations ? (
              <CommandCenterOrganizationMenu
                organizations={organizations}
                shownOrganizationId={shownOrganizationId}
                focusAfter={searchRef}
                onShow={(organizationId) => {
                  pick.showOrganization(organizationId)
                  setSearch("")
                }}
              />
            ) : null
          }
        />
      ) : null}
      <CommandList className="max-h-96 p-2">
        <CommandEmpty>
          <Trans>No agent matches this search.</Trans>
        </CommandEmpty>
        {isCampaignsFirst ? campaignGroup : null}
        {hasRecentGroup ? (
          <CommandGroup
            // Its tab names it; with no tab, its heading does.
            heading={isShowingRecent ? undefined : pick.recentName}
            className={COMMAND_GROUP_CLASSES}
          >
            {recentAgents.map((agent) => (
              <CommandCenterItem
                key={agent.id}
                // An agent is also a line of its project: the two lines differ by their value.
                value={`recent-${agent.id}`}
                icon={<AgentTypeIcon type={agent.type} />}
                name={agent.name}
                detail={hasTabs ? placeOf(agent.project) : undefined}
                keywords={[agent.name, agent.project.name, agent.project.organization.name]}
                isCurrent={agent.id === currentAgentId}
                onSelect={() => onSelect(agent)}
              />
            ))}
          </CommandGroup>
        ) : null}
        {(isShowingRecent ? [] : shownSections).map((section) => {
          const place = placeOf(section.project)
          const typeName = i18n._(AGENT_TYPE_SECTIONS[section.type])
          return (
            <CommandGroup
              key={section.key}
              heading={
                // The tab names the project; a search, which mixes them, names it on each section.
                hasTabs && isSearching ? (
                  <Trans comment="A section of the list that switches agent: where its agents are, then their type">
                    <span className="text-foreground">{place}</span> · {typeName}
                  </Trans>
                ) : (
                  typeName
                )
              }
              className={COMMAND_GROUP_CLASSES}
            >
              {section.agents.map((agent) => (
                <CommandCenterItem
                  key={agent.id}
                  value={agent.id}
                  icon={<AgentTypeIcon type={agent.type} />}
                  name={agent.name}
                  keywords={[agent.name, agent.project.name, agent.project.organization.name]}
                  isCurrent={agent.id === currentAgentId}
                  onSelect={() => onSelect(agent)}
                />
              ))}
            </CommandGroup>
          )
        })}
        {isCampaignsFirst ? null : campaignGroup}
      </CommandList>
      <CommandCenterKeys hasTabs={hasTabs} />
    </Command>
  )
}
