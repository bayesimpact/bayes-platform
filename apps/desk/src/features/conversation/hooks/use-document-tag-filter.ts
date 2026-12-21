import type {
  ConversationDocumentTagFilterDto,
  CreateConversationBodyDto,
} from "@bayes-platform/desk-contracts"
import { useState } from "react"

/**
 * The document tag a new conversation picks, for an agent whose settings let each conversation
 * narrow its search to one tag: what the person picked, whether a pick is missing, and the value
 * the conversation starts with. A pick of spaces alone counts as none, as the API reads it.
 */
export function useDocumentTagFilter(documentTagFilter: ConversationDocumentTagFilterDto | null) {
  const [picked, setPicked] = useState("")
  const [hasTriedToSend, setHasTriedToSend] = useState(false)
  const value = picked.trim()
  // The API refuses a conversation that picks no tag when the agent has no default.
  const isMissing = documentTagFilter !== null && !value && documentTagFilter.defaultValue === null
  const documentTagFilterValue: CreateConversationBodyDto["documentTagFilter"] = value || undefined
  return {
    picked,
    setPicked,
    isMissing,
    /** Whether to say that a pick is missing: the person tried to send without one. */
    isMissingShown: hasTriedToSend && isMissing,
    markTriedToSend: () => setHasTriedToSend(true),
    /** The tag the conversation starts with, or none to take the agent's default. */
    documentTagFilterValue,
  }
}
