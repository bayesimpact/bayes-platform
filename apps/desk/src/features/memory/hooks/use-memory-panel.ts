import { useStoredPanelOpening } from "@bayes-platform/app-ui/compositions/use-stored-panel-opening"
import type { AgentParamsDto } from "@bayes-platform/desk-contracts"
import { useQuery } from "@tanstack/react-query"
import { memoriesQueryOptions } from "../api/queries"

/**
 * The memory's tab in the side panel, the same from one conversation to the next: it keeps its
 * place when the next conversation opens with the memory.
 */
const MEMORY_TAB_ID = "memory"

/**
 * The memory's panel beside a conversation, a tab of the side panel. This device keeps whether
 * the person left it open or closed, for their next conversations: a panel left open shows again,
 * without taking the focus, when the conversation opens on an agent that remembers something.
 * That is decided once, so a fact the agent saves later opens nothing, and a panel found open
 * stays when the agent forgets everything. One the person opens takes the focus. The side panel's
 * menus open it, and its tab closes it.
 */
export function useMemoryPanel(agent: AgentParamsDto) {
  // useQuery: optional data, the opener's, which says whether the agent remembers anything.
  const { data: memories } = useQuery(memoriesQueryOptions(agent))
  const opening = useStoredPanelOpening({
    storageKey: "desk.memoryPanelOpen",
    isReady: memories !== undefined,
    hasContent: (memories?.length ?? 0) > 0,
  })
  return { id: MEMORY_TAB_ID, ...opening }
}
