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
import type { RefObject } from "react"
import { AgentTypeIcon } from "@/components/shared/AgentTypeIcon"
import { CommandSearchInput } from "@/components/shared/CommandSearchInput"
import { agentKeywordsOf, COMMAND_GROUP_CLASSES, matchScoreOf } from "../command-center"
import { useCommandCenterList } from "../hooks/use-command-center-list"
import { RECENT_LABEL } from "../hooks/use-command-center-tabs"
import type { StudioAgent, StudioProjectAgents } from "../studio-agents"
import { canCreateAgent, type StudioProject } from "../studio-projects"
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
 * What it shows is chosen in `useCommandCenterList`.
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
  // The ref apart: the compiler reads every other value as one a render may use.
  const { searchRef, ...list } = useCommandCenterList({
    groups,
    emptyProjects,
    currentAgentId,
    currentProjectId,
  })
  const { organizationToCreateIn, projectToCreateAgentIn, shownEmptyProject, placeOf } = list

  return (
    <Command
      // With no search to type in, the list itself takes the keys: the dialog focuses it.
      ref={list.hasSearch ? undefined : listRef}
      tabIndex={list.hasSearch ? undefined : -1}
      label={t`Search an agent`}
      className="rounded-none! p-0 outline-none"
      value={list.highlighted}
      onValueChange={list.setHighlighted}
      onKeyDown={list.handleKeyDown}
      // A line's value is an id, which a search must not match: only its names do.
      filter={(_value, typed, names = []) => matchScoreOf(names, typed)}
    >
      {list.hasSearch ? (
        <CommandSearchInput
          ref={searchRef}
          value={list.search}
          onValueChange={list.setSearch}
          placeholder={t`Search an agent or a workspace…`}
          end={
            <Kbd className="hidden sm:inline-flex">
              {t({ message: "Esc", comment: "The Escape key of a keyboard" })}
            </Kbd>
          }
        />
      ) : null}
      {list.tabs.length > 0 || organizationToCreateIn ? (
        <CommandCenterProjectTabs
          tabs={list.tabs}
          shownTab={list.shownTab}
          onShow={list.showTab}
          start={
            list.hasSeveralOrganizations ? (
              <CommandCenterOrganizationMenu
                organizations={list.organizations}
                shownOrganizationId={list.shownOrganizationId}
                focusAfter={searchRef}
                onShow={list.showOrganization}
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
        {list.hasRecentGroup ? (
          <CommandGroup
            // Its tab names it; with one project, there is no tab, and its heading does.
            heading={list.isShowingRecent ? undefined : i18n._(RECENT_LABEL)}
            className={COMMAND_GROUP_CLASSES}
          >
            {list.recentAgents.map((agent) => (
              <CommandCenterItem
                key={agent.id}
                // An agent is also a line of its project: the two lines differ by their value.
                value={`recent-${agent.id}`}
                icon={<AgentTypeIcon type={agent.type} />}
                name={agent.name}
                detail={list.hasSeveralProjects ? placeOf(agent.project) : undefined}
                keywords={agentKeywordsOf(agent)}
                isCurrent={agent.id === currentAgentId}
                onSelect={() => onSelect(agent)}
              />
            ))}
          </CommandGroup>
        ) : null}
        {list.shownSections.map((section) => {
          const place = placeOf(section.project)
          const typeName = i18n._(AGENT_TYPE_SECTIONS[section.type])
          return (
            <CommandGroup
              key={section.key}
              heading={
                // The tab names the project; a search, which mixes them, names it on each section.
                list.hasSeveralProjects && list.isSearching ? (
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
                  keywords={agentKeywordsOf(agent)}
                  isCurrent={agent.id === currentAgentId}
                  onSelect={() => onSelect(agent)}
                />
              ))}
            </CommandGroup>
          )
        })}
        {projectToCreateAgentIn ? (
          <CommandCenterNewAgent onCreate={() => onCreateAgent(projectToCreateAgentIn)} />
        ) : null}
        {shownEmptyProject ? (
          <CommandCenterEmptyWorkspace
            projectName={placeOf(shownEmptyProject)}
            onCreate={
              canCreateAgent(shownEmptyProject) ? () => onCreateAgent(shownEmptyProject) : undefined
            }
          />
        ) : null}
        {list.listedEmptyProjects.length > 0 ? (
          <CommandGroup heading={t`Workspaces with no agent`} className={COMMAND_GROUP_CLASSES}>
            {list.listedEmptyProjects.map((project) => (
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
      <CommandCenterKeys tabCount={list.tabs.length} hasDigits={list.search === ""} />
    </Command>
  )
}
