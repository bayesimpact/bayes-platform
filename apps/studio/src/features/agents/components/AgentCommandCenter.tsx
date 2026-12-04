import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import type { MyOrganizationOutputDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useRef } from "react"
import type { StudioAgent, StudioProjectAgents } from "../studio-agents"
import type { StudioProject } from "../studio-projects"
import { AgentCommandSearch } from "./AgentCommandSearch"

export type AgentCommandCenterProps = {
  groups: StudioProjectAgents[]
  /** The projects with no agent yet: each opens its own page. */
  emptyProjects: StudioProject[]
  /** The agent whose pages show, which the list marks. */
  currentAgentId: string | undefined
  /** The project with no agent whose page shows, which the list marks. */
  currentProjectId: string | undefined
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  onSelect: (agent: StudioAgent) => void
  onSelectProject: (project: StudioProject) => void
  /** Starts the creation of an agent in a project. */
  onCreateAgent: (project: StudioProject) => void
  /** Starts the creation of a project in an organization. */
  onCreateProject: (organization: MyOrganizationOutputDto) => void
}

/**
 * The command center that switches agent, in a wide dialog near the top of the window: the
 * agents of the person by project, with a search (`AgentCommandSearch`). The arrows move in the
 * list and Enter opens the agent. What it holds starts again each time it opens: its search,
 * and the project it shows. With no search, as for a single agent, the list takes the focus.
 */
export function AgentCommandCenter({ isOpen, onOpenChange, ...search }: AgentCommandCenterProps) {
  const listRef = useRef<HTMLDivElement>(null)
  return (
    // The dialog of shadcn's `CommandDialog`, with its title inside: the generated one keeps its
    // hidden title in the page while it is closed, a heading no page should carry.
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        // The search when there is one, its first focusable element; else the list.
        initialFocus={() => listRef.current ?? true}
        className="top-16 translate-y-0 gap-0 overflow-hidden rounded-xl! p-0 sm:top-24 sm:max-w-3xl"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>
            <Trans>Switch agent</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>Search an agent by its name, its workspace or its organization.</Trans>
          </DialogDescription>
        </DialogHeader>
        <AgentCommandSearch {...search} listRef={listRef} />
      </DialogContent>
    </Dialog>
  )
}
