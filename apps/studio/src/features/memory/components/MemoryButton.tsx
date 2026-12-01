import { Button } from "@bayes-platform/app-ui/components/button"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { BrainIcon } from "lucide-react"
import { memoriesQueryOptions } from "../api/queries"

export type MemoryButtonProps = {
  agent: AgentParamsDto
  isOpen: boolean
  onToggle: () => void
}

/**
 * The button that opens what the agent remembers, with how many facts. Hidden when the agent
 * remembers nothing, or the person cannot read its memory.
 */
export function MemoryButton({ agent, isOpen, onToggle }: MemoryButtonProps) {
  // useQuery: optional data, shown as a button once known; a 403 hides it without an error page.
  const { data: memories = [] } = useQuery(memoriesQueryOptions(agent))
  if (memories.length === 0 && !isOpen) return null
  const count = memories.length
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
