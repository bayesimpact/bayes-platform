import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandList,
} from "@bayes-platform/app-ui/components/command"
import { Kbd } from "@bayes-platform/app-ui/components/kbd"
import type { AgentTypeDto } from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { FolderIcon } from "lucide-react"
import { type KeyboardEvent, useRef, useState } from "react"
import { AgentTypeIcon } from "@/components/shared/AgentTypeIcon"
import { CommandSearchInput } from "@/components/shared/CommandSearchInput"
import {
  COMMAND_GROUP_CLASSES,
  commandSectionsOf,
  matchesEveryWord,
  openedProjectIdOf,
  recentAgentsOf,
  sectionsFromProject,
  tabBeside,
  tabOfDigit,
} from "../command-center"
import { RECENT_AGENTS_MAX, readRecentAgentIds } from "../recent-agents"
import { flattenStudioAgents, type StudioAgent, type StudioProjectAgents } from "../studio-agents"
import { canCreateAgent, type StudioProject } from "../studio-projects"
import { CommandCenterEmptyWorkspace } from "./CommandCenterEmptyWorkspace"
import { CommandCenterItem } from "./CommandCenterItem"
import { CommandCenterKeys } from "./CommandCenterKeys"
import { CommandCenterProjectTabs } from "./CommandCenterProjectTabs"

/** One section per type of agent, each named once rather than on every line. */
const AGENT_TYPE_SECTIONS = {
  conversation: msg`Conversation agents`,
  extraction: msg`Extraction agents`,
} satisfies Record<AgentTypeDto, MessageDescriptor>

/** The tab of the agents opened last, beside the tabs of the projects, which take their ids. */
const RECENT_TAB = "recent"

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
  /** Starts the creation of the first agent of a project with none. */
  onCreateAgent: (project: StudioProject) => void
}

/**
 * The search and the list of the command center. With several projects, tabs sit under the
 * search: first the agents the person opened last on this device, the one on screen first, which
 * the list opens on, then a tab per project, whose agents the list holds by type, conversation
 * agents first. Tab goes one tab to the right and Shift+Tab to the left, and a digit opens the
 * tab of its rank while the search is empty. A search looks in every project, the shown one
 * first, on the names of the agents, projects and organizations. A person with one project
 * gets no tab: the agents opened
 * last head the list, once there are more agents than these few. The tab of a project with no
 * agent offers to create its first one; a search lists such a project, which opens its page.
 */
export function AgentCommandSearch({
  groups,
  emptyProjects,
  currentAgentId,
  currentProjectId,
  onSelect,
  onSelectProject,
  onCreateAgent,
}: AgentCommandSearchProps) {
  const { t, i18n } = useLingui()
  const [search, setSearch] = useState("")
  const searchRef = useRef<HTMLInputElement>(null)
  const [pickedTab, setPickedTab] = useState<string | undefined>(undefined)
  // Read once as the dialog opens: the agent it opens next joins them for the next time.
  const [recentAgentIds] = useState(readRecentAgentIds)
  const agents = flattenStudioAgents(groups)
  const projects = [...groups.map((group) => group.project), ...emptyProjects]
  const hasSeveralProjects = projects.length > 1
  const hasSeveralOrganizations =
    new Set(projects.map((project) => project.organization.id)).size > 1
  const isSearching = search.trim() !== ""
  const isByTab = hasSeveralProjects && !isSearching
  const recentAgents = recentAgentsOf(recentAgentIds, agents, currentAgentId)
  // The agent on screen alone is no list of recent ones.
  const hasRecentTab = hasSeveralProjects && recentAgents.length > 1
  const shownTab =
    pickedTab ??
    (hasRecentTab
      ? RECENT_TAB
      : openedProjectIdOf(projects, agents, {
          agentId: currentAgentId,
          projectId: currentProjectId,
        }))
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
  // With one project, the agents opened last head the list: with a handful of agents, they
  // would only repeat it.
  const hasRecentGroup =
    isShowingRecent ||
    (!hasSeveralProjects &&
      !isSearching &&
      recentAgents.length > 1 &&
      agents.length > RECENT_AGENTS_MAX)

  const tabs = hasSeveralProjects
    ? [
        ...(hasRecentTab
          ? [
              {
                id: RECENT_TAB,
                name: t({ message: "Recent", comment: "The agents the person opened last" }),
              },
            ]
          : []),
        ...projects.map((project) => ({
          id: project.id,
          name: placeOf(project),
          agentCount: agents.filter((agent) => agent.project.id === project.id).length,
        })),
      ]
    : []
  const showTab = (tab: string) => {
    setPickedTab(tab)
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
    if (tabs.length === 0 || event.altKey || event.ctrlKey || event.metaKey) return
    const tabIds = tabs.map((tab) => tab.id)
    const tab =
      event.key === "Tab"
        ? tabBeside(tabIds, shownTab, event.shiftKey ? -1 : 1)
        : search === ""
          ? tabOfDigit(tabIds, event.key)
          : undefined
    if (tab === undefined) return
    event.preventDefault()
    showTab(tab)
  }

  return (
    <Command
      label={t`Search an agent`}
      className="rounded-none! p-0"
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
      {tabs.length > 0 ? (
        <CommandCenterProjectTabs
          tabs={tabs}
          shownTab={isSearching ? undefined : shownTab}
          onShow={showTab}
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
      <CommandCenterKeys hasTabs={tabs.length > 0} />
    </Command>
  )
}
