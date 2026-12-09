import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { BrainIcon } from "lucide-react"
import { memoriesQueryOptions } from "../api/queries"
import { isMemoryOffered } from "../memory-offer"

/**
 * Declares the memory to the side panel, whose menus list it: the bar's side panel button while
 * the panel is closed, its « + » button while the memory's tab is. Its title says how many facts
 * the agent remembers. Nothing is declared while it remembers none and the tab is closed
 * (`isMemoryOffered`).
 */
export function useMemoryOpener(
  agent: AgentParamsDto,
  /** The memory's panel, as `useMemoryPanel` gives it. */
  memory: { id: string; isOpen: boolean; open: () => void },
) {
  const { t } = useLingui()
  // useQuery: optional data, as for the Memory button; a 403 declares nothing.
  const { data: memories = [] } = useQuery(memoriesQueryOptions(agent))
  const count = memories.length
  useSidePanelOpener(
    isMemoryOffered(count, memory.isOpen)
      ? {
          id: memory.id,
          // The Memory button's own text, which the catalog holds with its comment.
          title: t`Memory (${count})`,
          icon: <BrainIcon aria-hidden />,
          open: memory.open,
        }
      : null,
  )
}
