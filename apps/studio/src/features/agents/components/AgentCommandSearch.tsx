import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandList,
} from "@bayes-platform/app-ui/components/command"
import { Kbd } from "@bayes-platform/app-ui/components/kbd"
import type { AgentTypeDto, MyOrganizationOutputDto } from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { FolderIcon } from "lucide-react"
import { type KeyboardEvent, type RefObject, useRef, useState } from "react"
import { AgentTypeIcon } from "@/components/shared/AgentTypeIcon"
import { CommandSearchInput } from "@/components/shared/CommandSearchInput"
import {
  COMMAND_GROUP_CLASSES,
  commandSectionsOf,
  matchesEveryWord,
  recentAgentsOf,
  sectionsFromProject,
} from "../command-center"
import { focusRowEnd, isRowEnd, keyStopOf } from "../command-center-row"
import { RECENT_TAB, useCommandCenterTabs } from "../hooks/use-command-center-tabs"
import { RECENT_AGENTS_MAX, readRecentAgentIds } from "../recent-agents"
import { flattenStudioAgents, type StudioAgent, type StudioProjectAgents } from "../studio-agents"
import { canCreateAgent, canCreateProject, type StudioProject } from "../studio-projects"
import { CommandCenterEmptyWorkspace } from "./CommandCenterEmptyWorkspace"
import { CommandCenterItem } from "./CommandCenterItem"
import { CommandCenterKeys } from "./CommandCenterKeys"
import { CommandCenterNewAgent } from "./CommandCenterNewAgent"
import { CommandCenterOrganizationMenu } from "./CommandCenterOrganizationMenu"
import { CommandCenterProjectTabs } from "./CommandCenterProjectTabs"
import { CreateWorkspaceButton } from "./CreateWorkspaceButton"

/** One section per type of agent, each named once rather than on every line. */
const AGENT_TYPE_SECTIONS = {
  conversation: msg`Conversation agents`,
  extraction: msg`Extraction agents`,
} satisfies Record<AgentTypeDto, MessageDescriptor>

export type AgentCommandSearchProps = {
  groups: StudioProjectAgents[]
  /** The projects with no agent yet: each opens its own page. */
  emptyProjects: StudioProject[]
  /** The agent whose pages show, which the list marks. */
  currentAgentId: string | undefined
  /** The project with no agent whose page shows, which the list marks. */
  currentProjectId: string | undefined
  onSelect: (agent: StudioAgent) => void
  onSelectProject: (project: StudioProject) => void
  /** Starts the creation of an agent in a project. */
  onCreateAgent: (project: StudioProject) => void
  /** Starts the creation of a project in an organization. */
  onCreateProject: (organization: MyOrganizationOutputDto) => void
  /** The element of the list, which takes the keys when there is no search to type in. */
  listRef?: RefObject<HTMLDivElement | null>
}

/**
 * The search and the list of the command center. With several projects, tabs sit under the
 * search: first the agents the person opened last on this device, the one on screen first, which
 * the list opens on, then a tab per project, whose agents the list holds by type, conversation
 * agents first. Tab goes one tab to the right and Shift+Tab to the left, and a digit opens the
 * tab of its rank while the search is empty. A search looks in every project, the shown one
 * first, on the names of the agents, projects and organizations. With several organizations,
 * the row of the tabs starts with the choice of the one whose projects they are, while a search
 * and the recent agents span them all. A person with one project gets no tab: the agents
 * opened last head the list, once there are more agents than these few. The tab of a project
 * with no agent offers to create its first one, and the tab of another one ends with a line
 * that creates one more; a search lists a project with no agent, which opens its page. A person
 * with a single agent and nowhere else to go has nothing to search: the list shows with no
 * search above it. The row of the tabs ends with the button that creates a project, for a person who may
 * in the organization the tabs are of: with one project, the row holds that button alone.
 */
export function AgentCommandSearch({
  groups,
  emptyProjects,
  currentAgentId,
  currentProjectId,
  onSelect,
  onSelectProject,
  onCreateAgent,
  onCreateProject,
  listRef,
}: AgentCommandSearchProps) {
  const { t, i18n } = useLingui()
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
  const { tabs, shownTab, organizations, shownOrganizationId, ...pick } = useCommandCenterTabs({
    projects,
    agents,
    recentAgents,
    currentAgentId,
    currentProjectId,
  })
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
  const shownSections = isByTab
    ? sections.filter((section) => section.project.id === shownTab)
    : sectionsFromProject(sections, shownTab)
  // A project with no agent has its tab, which offers its first agent; a search lists it.
  const shownEmptyProject = isByTab
    ? emptyProjects.find((project) => project.id === shownTab)
    : undefined
  const listedEmptyProjects = isByTab ? [] : emptyProjects
  // The project whose agents the list shows, by its tab or as the only one: its last line
  // creates one more agent there, for a person who may. A search mixes the projects.
  const listedProject = isSearching
    ? undefined
    : groups.find((group) => group.project.id === (isByTab ? shownTab : groups[0]?.project.id))
        ?.project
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
  /**
   * The keys of the row of the tabs, from anywhere in the dialog (`keyStopOf`): Tab and Shift+Tab
   * go along the tabs and the controls beside them, in place of the move of the focus, and a
   * digit opens the tab of its rank.
   */
  const handleKeyDown = (event: KeyboardEvent) => {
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

  return (
    <Command
      // With no search to type in, the list itself takes the keys: the dialog focuses it.
      ref={hasSearch ? undefined : listRef}
      tabIndex={hasSearch ? undefined : -1}
      label={t`Search an agent`}
      className="rounded-none! p-0 outline-none"
      value={pick.highlighted}
      onValueChange={pick.setHighlighted}
      onKeyDown={handleKeyDown}
      // A line's value is an id, which a search must not match: only its names do.
      filter={(_value, typed, names = []) => matchesEveryWord(names, typed)}
    >
      {hasSearch ? (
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
      ) : null}
      {tabs.length > 0 || organizationToCreateIn ? (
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
          end={
            organizationToCreateIn ? (
              <CreateWorkspaceButton onCreate={() => onCreateProject(organizationToCreateIn)} />
            ) : null
          }
        />
      ) : null}
      <CommandList className="max-h-96 p-2">
        <CommandEmpty>
          <Trans>No agent matches this search.</Trans>
        </CommandEmpty>
        {hasRecentGroup ? (
          <CommandGroup
            // Its tab names it; with one project, there is no tab, and its heading does.
            heading={
              isShowingRecent
                ? undefined
                : t({ message: "Recent", comment: "The agents the person opened last" })
            }
            className={COMMAND_GROUP_CLASSES}
          >
            {recentAgents.map((agent) => (
              <CommandCenterItem
                key={agent.id}
                // An agent is also a line of its project: the two lines differ by their value.
                value={`recent-${agent.id}`}
                icon={<AgentTypeIcon type={agent.type} />}
                name={agent.name}
                detail={hasSeveralProjects ? placeOf(agent.project) : undefined}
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
                hasSeveralProjects && isSearching ? (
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
        {listedProject && !isShowingRecent && canCreateAgent(listedProject) ? (
          <CommandCenterNewAgent onCreate={() => onCreateAgent(listedProject)} />
        ) : null}
        {shownEmptyProject ? (
          <CommandCenterEmptyWorkspace
            projectName={placeOf(shownEmptyProject)}
            onCreate={
              canCreateAgent(shownEmptyProject) ? () => onCreateAgent(shownEmptyProject) : undefined
            }
          />
        ) : null}
        {listedEmptyProjects.length > 0 ? (
          <CommandGroup heading={t`Workspaces with no agent`} className={COMMAND_GROUP_CLASSES}>
            {listedEmptyProjects.map((project) => (
              <CommandCenterItem
                key={project.id}
                value={project.id}
                icon={<FolderIcon aria-hidden />}
                name={placeOf(project)}
                keywords={[project.name, project.organization.name]}
                isCurrent={project.id === currentProjectId}
                onSelect={() => onSelectProject(project)}
              />
            ))}
          </CommandGroup>
        ) : null}
      </CommandList>
      <CommandCenterKeys hasTabs={tabs.length > 0} hasDigits={search === ""} />
    </Command>
  )
}
