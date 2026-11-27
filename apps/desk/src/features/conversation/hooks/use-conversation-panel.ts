import type { OpenedResource } from "@caseai-connect/chat"
import { useState } from "react"

/** The panel of the chat that shows: the forms, a resource a reply points to, or none. */
type ChatPanel = "forms" | OpenedResource | null

/**
 * The panels docked beside the conversation, as artifacts in the Claude app: the chat's (the forms,
 * or a resource a reply points to) and the owner's, one at a time. Opening the owner's panel closes
 * the chat's, which does not come back when the owner's closes.
 */
export function useConversationPanel(isOwnerPanelOpen: boolean) {
  const [openPanel, setOpenPanel] = useState<ChatPanel>(null)
  const [wasOwnerPanelOpen, setWasOwnerPanelOpen] = useState(isOwnerPanelOpen)
  // Adjusted while rendering, as React advises for a state that follows a prop.
  if (isOwnerPanelOpen !== wasOwnerPanelOpen) {
    setWasOwnerPanelOpen(isOwnerPanelOpen)
    if (isOwnerPanelOpen) setOpenPanel(null)
  }
  return {
    isFormsOpen: openPanel === "forms",
    openedResource: typeof openPanel === "object" ? openPanel : null,
    toggleForms: () => setOpenPanel((current) => (current === "forms" ? null : "forms")),
    openResource: (resource: OpenedResource) => setOpenPanel(resource),
    close: () => setOpenPanel(null),
  }
}
