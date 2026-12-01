import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import { Trans } from "@lingui/react/macro"
import type { DeskAgent, DeskProjectAgents } from "../desk-agents"
import { AgentCommandSearch } from "./AgentCommandSearch"

export type AgentCommandCenterProps = {
  groups: DeskProjectAgents[]
  /** The agent whose pages show, which the list marks. */
  currentAgentId: string
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  onSelect: (agent: DeskAgent) => void
}

/**
 * The command center that switches agent, in a wide dialog near the top of the window: the
 * agents of the person by project, with a search (`AgentCommandSearch`). The arrows move in the
 * list and Enter opens the agent. What it holds starts again each time it opens: its search,
 * and the project it shows.
 */
export function AgentCommandCenter({ isOpen, onOpenChange, ...search }: AgentCommandCenterProps) {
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
            <Trans>Search an agent by its name, its workspace or its organization.</Trans>
          </DialogDescription>
        </DialogHeader>
        <AgentCommandSearch {...search} />
      </DialogContent>
    </Dialog>
  )
}
