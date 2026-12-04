import type { AgentParamsDto } from "@bayes-platform/desk-contracts"
import { useStoredFlag } from "@bayes-platform/frontend-lib"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { memoriesQueryOptions } from "../api/queries"

/**
 * Whether the memory's panel shows beside a conversation. This device keeps whether the person
 * left it open or closed, for their next conversations: a panel left open shows again, without
 * taking the focus, when the conversation opens on an agent that remembers something. That is
 * decided once, so a fact the agent saves later opens nothing, and a panel found open stays when
 * the agent forgets everything. One the person opens takes the focus.
 */
export function useMemoryPanel(agent: AgentParamsDto) {
  // useQuery: optional data, the button's, which says whether the agent remembers anything.
  const { data: memories } = useQuery(memoriesQueryOptions(agent))
  const [isLeftOpen, storeIsLeftOpen] = useStoredFlag("desk.memoryPanelOpen")
  // Whether the panel left open shows on this page, decided once the memories first arrive.
  const [isFoundOpen, setIsFoundOpen] = useState<boolean | null>(null)
  // Adjusted while rendering, as React advises for a state that follows the data.
  if (isFoundOpen === null && memories !== undefined) {
    setIsFoundOpen(isLeftOpen === true && memories.length > 0)
  }
  // Whether the person opened the panel on this page, rather than found it open.
  const [isOpenedHere, setIsOpenedHere] = useState(false)
  const isOpen = isOpenedHere || isFoundOpen === true
  const close = () => {
    // The chat closes the panel as it opens its own, which says nothing of a panel not shown.
    if (!isOpen) return
    setIsOpenedHere(false)
    setIsFoundOpen(false)
    storeIsLeftOpen(false)
  }
  return {
    isOpen,
    takesFocus: isOpenedHere,
    toggle: () => {
      if (isOpen) return close()
      setIsOpenedHere(true)
      storeIsLeftOpen(true)
    },
    close,
  }
}
