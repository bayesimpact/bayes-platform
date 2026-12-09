import { useSidePanelTabState } from "@bayes-platform/app-ui/compositions/use-side-panel-tab"
import type { ConversationParamsDto } from "@bayes-platform/studio-contracts"
import { useState } from "react"

/**
 * The memory's panel beside a conversation, a tab of the side panel named after the
 * conversation: whether it is open, and its button's toggle. Open behind another tab, the button
 * brings it forward; in front, it closes it.
 */
export function useMemoryPanel(conversation: ConversationParamsDto) {
  const id = `memory:${conversation.agentSessionId}`
  const [isOpen, setIsOpen] = useState(false)
  // The memory's tab in the side panel, which the shell gives: none outside it.
  const tab = useSidePanelTabState(id)
  const toggle = () => {
    if (isOpen && tab?.isOpen && !tab.isActive) tab.activate()
    else setIsOpen(!isOpen)
  }
  return { id, isOpen, toggle, open: () => setIsOpen(true), close: () => setIsOpen(false) }
}
