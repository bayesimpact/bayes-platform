import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandList,
} from "@bayes-platform/app-ui/components/command"
import { Kbd } from "@bayes-platform/app-ui/components/kbd"
import type { AgentTypeDto } from "@bayes-platform/desk-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { useRef } from "react"
import { CommandSearchInput } from "@/components/shared/CommandSearchInput"
import { COMMAND_GROUP_CLASSES, keywordsOf, matchScoreOf } from "../command-center"
import type { DeskAgent, DeskProjectAgents } from "../desk-agents"
import { useCommandCenterList } from "../hooks/use-command-center-list"
import { AgentTypeIcon } from "./AgentTypeIcon"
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
  groups: DeskProjectAgents[]
  /** The agent whose pages show, which the list marks. */
  currentAgentId: string
  onSelect: (agent: DeskAgent) => void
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
 * opened last head the list, once there are more agents than these few. What the list shows
 * comes from `useCommandCenterList`.
 */
export function AgentCommandSearch({ groups, currentAgentId, onSelect }: AgentCommandSearchProps) {
  const { t, i18n } = useLingui()
  const searchRef = useRef<HTMLInputElement>(null)
  const list = useCommandCenterList({ groups, currentAgentId, searchRef })
  const { organizations } = list

  return (
    <Command
      label={t`Search an agent`}
      className="rounded-none! p-0"
      value={list.highlighted}
      onValueChange={list.setHighlighted}
      onKeyDown={list.handleKeyDown}
      // A line's value is an id, which a search must not match: only its names do.
      filter={(_value, typed, names = []) => matchScoreOf(names, typed)}
    >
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
      {list.tabs.length > 0 ? (
        <CommandCenterProjectTabs
          tabs={list.tabs}
          shownTab={list.shownTab}
          onShow={list.showTab}
          start={
            organizations ? (
              <CommandCenterOrganizationMenu
                organizations={organizations}
                shownOrganizationId={list.shownOrganizationId}
                focusAfter={searchRef}
                onShow={list.showOrganization}
              />
            ) : null
          }
        />
      ) : null}
      <CommandList className="max-h-96 p-2">
        <CommandEmpty>
          <Trans>No agent matches this search.</Trans>
        </CommandEmpty>
        {list.recentAgents.length > 0 ? (
          <CommandGroup
            // Its tab names it; with one project, there is no tab, and its heading does.
            heading={list.recentHeading}
            className={COMMAND_GROUP_CLASSES}
          >
            {list.recentAgents.map((agent) => (
              <CommandCenterItem
                key={agent.id}
                // An agent is also a line of its project: the two lines differ by their value.
                value={`recent-${agent.id}`}
                icon={<AgentTypeIcon type={agent.type} />}
                name={agent.name}
                detail={list.hasSeveralProjects ? list.placeOf(agent.project) : undefined}
                keywords={keywordsOf(agent)}
                isCurrent={agent.id === currentAgentId}
                onSelect={() => onSelect(agent)}
              />
            ))}
          </CommandGroup>
        ) : null}
        {list.sections.map((section) => {
          const place = list.placeOf(section.project)
          const typeName = i18n._(AGENT_TYPE_SECTIONS[section.type])
          return (
            <CommandGroup
              key={section.key}
              heading={
                // The tab names the project; a search, which mixes them, names it on each section.
                list.isNamingPlaces ? (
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
                  keywords={keywordsOf(agent)}
                  isCurrent={agent.id === currentAgentId}
                  onSelect={() => onSelect(agent)}
                />
              ))}
            </CommandGroup>
          )
        })}
      </CommandList>
      <CommandCenterKeys tabCount={list.tabs.length} hasDigits={list.search === ""} />
    </Command>
  )
}
