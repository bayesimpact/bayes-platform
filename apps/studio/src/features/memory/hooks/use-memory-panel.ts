import type { ConversationParamsDto } from "@bayes-platform/studio-contracts"
import { useState } from "react"

/**
 * The memory's panel beside a conversation, a tab of the side panel named after the
 * conversation: whether it is open, and how to open and close it. The side panel's menus open
 * it, and its tab closes it.
 */
export function useMemoryPanel(conversation: ConversationParamsDto) {
  const id = `memory:${conversation.agentSessionId}`
  const [isOpen, setIsOpen] = useState(false)
  return { id, isOpen, open: () => setIsOpen(true), close: () => setIsOpen(false) }
}
