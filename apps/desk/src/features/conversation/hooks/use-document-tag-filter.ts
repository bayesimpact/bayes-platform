import type {
  ConversationDocumentTagFilterDto,
  CreateConversationBodyDto,
} from "@bayes-platform/desk-contracts"
import { useState } from "react"

/**
 * The document tag a new conversation picks, for an agent whose settings let each conversation
 * narrow its search to one tag: the id of the tag the person picked, whether a pick is missing,
 * and the tag the conversation starts with.
 */
export function useDocumentTagFilter(documentTagFilter: ConversationDocumentTagFilterDto | null) {
  const [picked, setPicked] = useState("")
  const [hasTriedToSend, setHasTriedToSend] = useState(false)
  // The API refuses a conversation that picks no tag when the agent has no default.
  const isMissing = documentTagFilter !== null && !picked && documentTagFilter.defaultTagId === null
  const documentTagId: CreateConversationBodyDto["documentTagId"] = picked || undefined
  return {
    picked,
    setPicked,
    isMissing,
    /** Whether to say that a pick is missing: the person tried to send without one. */
    isMissingShown: hasTriedToSend && isMissing,
    markTriedToSend: () => setHasTriedToSend(true),
    /** The id of the tag the conversation starts with, or none to take the agent's default. */
    documentTagId,
  }
}
