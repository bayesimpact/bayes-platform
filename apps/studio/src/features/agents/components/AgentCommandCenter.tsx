import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@bayes-platform/app-ui/components/command"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import { Kbd } from "@bayes-platform/app-ui/components/kbd"
import { type AgentTypeDto, agentTypeSchema } from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { ArrowRightIcon, FolderIcon } from "lucide-react"
import type { ReactNode } from "react"
import { AgentTypeIcon } from "@/components/shared/AgentTypeIcon"
import { CommandSearchInput } from "@/components/shared/CommandSearchInput"
import type { StudioAgent, StudioProjectAgents } from "../studio-agents"
import type { StudioProject } from "../studio-projects"

export type AgentCommandCenterProps = {
  groups: StudioProjectAgents[]
  /** The projects with no agent yet, which the list ends with: each opens its own page. */
  emptyProjects: StudioProject[]
  /** The agent whose pages show, which the list marks. */
  currentAgentId: string | undefined
  /** The project with no agent whose page shows, which the list marks. */
  currentProjectId: string | undefined
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  onSelect: (agent: StudioAgent) => void
  onSelectProject: (project: StudioProject) => void
}

/**
 * Whether an agent's names hold every word of the search, in any order: "billing reader" finds
 * the Invoice Reader of the Billing project. A fuzzy match would also find names that only hold
 * the letters, which reads as noise in a list of names.
 */
function matchesEveryWord(names: string[], search: string): number {
  const text = names.join(" ").toLocaleLowerCase()
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean)
  return words.every((word) => text.includes(word)) ? 1 : 0
}

/**
 * One section per type of agent, in the order of the contracts, each named once rather than on
 * every line.
 */
const AGENT_TYPE_SECTIONS = {
  conversation: msg`Conversation agents`,
  extraction: msg`Extraction agents`,
} satisfies Record<AgentTypeDto, MessageDescriptor>

/**
 * The command center that switches agent: every agent of the person, by project, then within
 * a project by type, conversation agents first, in a wide
 * dialog near the top of the window, with a search on the names of the agents, projects and
 * organizations. The arrows move in the list and Enter opens the agent. The projects with no
 * agent yet come last, in a section of their own: each opens its page, where its first agent
 * is created.
 */
export function AgentCommandCenter({
  groups,
  emptyProjects,
  currentAgentId,
  currentProjectId,
  isOpen,
  onOpenChange,
  onSelect,
  onSelectProject,
}: AgentCommandCenterProps) {
  const { t, i18n } = useLingui()
  const projects = [...groups.map((group) => group.project), ...emptyProjects]
  const hasSeveralProjects = projects.length > 1
  const hasSeveralOrganizations =
    new Set(projects.map((project) => project.organization.id)).size > 1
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
  // One section per project and type: a search that leaves no agent of a type in a project hides
  // that section alone, and the project's name stays on the other one.
  const sections = groups.flatMap(({ project, agents }) =>
    agentTypeSchema.options.flatMap((type) => {
      const agentsOfType = agents.filter((agent) => agent.type === type)
      if (agentsOfType.length === 0) return []
      return [{ key: `${project.id}-${type}`, place: placeOf(project), type, agents: agentsOfType }]
    }),
  )

  return (
    // The dialog of shadcn's `CommandDialog`, with its title inside: the generated one keeps its
    // hidden title in the page while it is closed, a heading no page should carry.
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-16 translate-y-0 gap-0 overflow-hidden rounded-xl! p-0 sm:top-24 sm:max-w-3xl"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>
            <Trans>Switch agent</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>Search an agent by its name, its project or its organization.</Trans>
          </DialogDescription>
        </DialogHeader>
        <Command
          label={t`Search an agent`}
          className="rounded-none! p-0"
          // An item's value is the agent's id, which a search must not match: only its names do.
          filter={(_agentId, search, names = []) => matchesEveryWord(names, search)}
        >
          <CommandSearchInput
            placeholder={t`Search an agent or a project…`}
            end={
              <Kbd className="hidden sm:inline-flex">
                {t({ message: "Esc", comment: "The Escape key of a keyboard" })}
              </Kbd>
            }
          />
          <CommandList className="max-h-96 p-2">
            <CommandEmpty>
              <Trans>No agent matches this search.</Trans>
            </CommandEmpty>
            {sections.map((section) => {
              const place = section.place
              const typeName = i18n._(AGENT_TYPE_SECTIONS[section.type])
              return (
                <CommandGroup
                  key={section.key}
                  heading={
                    hasSeveralProjects ? (
                      <Trans comment="A section of the list that switches agent: where its agents are, then their type">
                        <span className="text-foreground">{place}</span> · {typeName}
                      </Trans>
                    ) : (
                      typeName
                    )
                  }
                  className="**:[[cmdk-group-heading]]:px-3 **:[[cmdk-group-heading]]:pt-3"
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
            {emptyProjects.length > 0 ? (
              <CommandGroup
                heading={t`Projects with no agent`}
                className="**:[[cmdk-group-heading]]:px-3 **:[[cmdk-group-heading]]:pt-3"
              >
                {emptyProjects.map((project) => (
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
          {/* The keys of the list, for who has a keyboard: a phone shows none. */}
          <div className="hidden flex-wrap items-center gap-x-5 gap-y-1 border-t bg-muted/50 px-4 py-2.5 text-xs text-muted-foreground sm:flex">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              <Trans comment="What the arrow keys do in the list that switches agent">
                to move
              </Trans>
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>↵</Kbd>
              <Trans comment="What the Enter key does in the list that switches agent">
                to open
              </Trans>
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  )
}

type CommandCenterItemProps = {
  /** The id of the agent or of the project, which a search never matches. */
  value: string
  icon: ReactNode
  name: string
  /** The names a search matches: the agent's, and where it is. */
  keywords: string[]
  /** Whether its pages show: it takes the color of the sidebar's active link. */
  isCurrent: boolean
  onSelect: () => void
}

/** A line of the list, an agent with the icon of its type or a project, with its mark when current. */
function CommandCenterItem({
  value,
  icon,
  name,
  keywords,
  isCurrent,
  onSelect,
}: CommandCenterItemProps) {
  return (
    <CommandItem
      value={value}
      keywords={keywords}
      onSelect={onSelect}
      className={cn(
        "gap-3 px-3 py-2.5",
        isCurrent &&
          "text-primary *:[svg]:text-primary data-selected:text-primary data-selected:*:[svg]:text-primary",
      )}
    >
      {icon}
      <span className="min-w-0 truncate font-medium">{name}</span>
      <CommandShortcut className="flex items-center gap-2 tracking-normal">
        {isCurrent ? (
          <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
            <Trans comment="Marks the agent whose pages show, in the list that switches agent">
              Current
            </Trans>
          </span>
        ) : null}
        <ArrowRightIcon
          aria-hidden
          className="opacity-0 group-data-selected/command-item:opacity-100"
        />
      </CommandShortcut>
    </CommandItem>
  )
}
