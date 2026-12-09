import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { BrainIcon } from "lucide-react"
import { memoriesQueryOptions } from "../api/queries"

export type MemoryOpenerProps = {
  agent: AgentParamsDto
  /** The id of the memory's tab in the side panel (`useMemoryPanel`). */
  id: string
  /** Whether the memory's tab is open, in front or not. */
  isOpen: boolean
  onOpen: () => void
}

/**
 * Declares the memory to the side panel, which lists it behind its « + » button while it shows,
 * in place of the Memory button of the bar: with how many facts, as the button names it. Nothing
 * is declared where the button would not show: the agent remembers nothing, or the person cannot
 * read its memory. It renders nothing.
 */
export function MemoryOpener({ agent, id, isOpen, onOpen }: MemoryOpenerProps) {
  const { t } = useLingui()
  // useQuery: optional data, as for the Memory button; a 403 declares nothing.
  const { data: memories = [] } = useQuery(memoriesQueryOptions(agent))
  const count = memories.length
  useSidePanelOpener(
    count === 0 && !isOpen
      ? null
      : {
          id,
          // The Memory button's own text, which the catalog holds with its comment.
          title: t`Memory (${count})`,
          icon: <BrainIcon aria-hidden />,
          open: onOpen,
        },
  )
  return null
}
