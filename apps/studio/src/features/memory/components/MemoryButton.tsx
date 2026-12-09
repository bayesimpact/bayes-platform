import { Button } from "@bayes-platform/app-ui/components/button"
import { useIsSidePanelHostOpen } from "@bayes-platform/app-ui/compositions/use-side-panel-host-open"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { BrainIcon } from "lucide-react"
import { memoriesQueryOptions } from "../api/queries"
import { isMemoryOffered } from "../memory-offer"

export type MemoryButtonProps = {
  agent: AgentParamsDto
  /** Whether the memory's tab is open, in front or not. */
  isOpen: boolean
  onToggle: () => void
}

/**
 * The button that opens what the agent remembers, with how many facts, brings its tab forward
 * when another tab of the side panel is in front, and closes it when it is. It stays pressed
 * while the tab is open. Hidden when the agent remembers nothing, or the person cannot read its
 * memory, and while the side panel shows: the panel's « + » menu opens the memory then.
 */
export function MemoryButton({ agent, isOpen, onToggle }: MemoryButtonProps) {
  // useQuery: optional data, shown as a button once known; a 403 hides it without an error page.
  const { data: memories = [] } = useQuery(memoriesQueryOptions(agent))
  const isSidePanelOpen = useIsSidePanelHostOpen()
  const count = memories.length
  // While the side panel shows, the memory opens from its « + » menu (`useMemoryOpener`).
  if (isSidePanelOpen || !isMemoryOffered(count, isOpen)) return null
  return (
    <Button
      variant={isOpen ? "secondary" : "outline"}
      size="sm"
      aria-pressed={isOpen}
      onClick={onToggle}
    >
      <BrainIcon data-icon="inline-start" aria-hidden />
      <Trans comment="The button that opens what the agent remembers, with the number of facts">
        Memory ({count})
      </Trans>
    </Button>
  )
}
