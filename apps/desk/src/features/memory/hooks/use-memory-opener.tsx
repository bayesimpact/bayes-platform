import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import type { AgentParamsDto } from "@bayes-platform/desk-contracts"
import { useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { BrainIcon } from "lucide-react"
import { memoriesQueryOptions } from "../api/queries"
import { isMemoryOffered } from "../memory-offer"
import type { useMemoryPanel } from "./use-memory-panel"

/**
 * The playground has its twin (`apps/studio/src/features/memory/hooks/use-memory-opener.tsx`).
 *
 * Declares the memory to the side panel, whose menus list it: the bar's side panel button while
 * the panel is closed, its « + » button while the memory's tab is. It is the conversation's
 * default tab, which the bar's button opens first. Its title says how many facts the agent
 * remembers. Nothing is declared while it remembers none and the tab is closed
 * (`isMemoryOffered`).
 */
export function useMemoryOpener(
  agent: AgentParamsDto,
  /** The memory's panel, as `useMemoryPanel` gives it. */
  memory: Pick<ReturnType<typeof useMemoryPanel>, "id" | "isOpen" | "open">,
) {
  const { t } = useLingui()
  // useQuery: optional data, read by the memory's panel too; a 403 declares nothing.
  const { data: memories = [] } = useQuery(memoriesQueryOptions(agent))
  const count = memories.length
  useSidePanelOpener(
    isMemoryOffered(count, memory.isOpen)
      ? {
          id: memory.id,
          title: t({
            message: `Memory (${count})`,
            comment: "What opens what the agent remembers, with the number of facts",
          }),
          icon: <BrainIcon aria-hidden />,
          isDefault: true,
          open: memory.open,
        }
      : null,
  )
}
