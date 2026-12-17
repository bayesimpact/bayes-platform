import type {
  ConversationParamsDto,
  MessageFeedbackInputDto,
  MessageParamsDto,
} from "@bayes-platform/chat-contracts"
import { openInTab } from "@bayes-platform/frontend-lib"
import { type McpAppMountError, probeMcpAppSandbox } from "@bayes-platform/mcp-app-host"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useChat } from "../chat-context"
import type { OutgoingMessage } from "../chat-messages"

/** Sends a message in a conversation and streams the replies into its messages. */
export function useSendMessage(conversation: ConversationParamsDto) {
  const chat = useChat()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (outgoing: OutgoingMessage) =>
      chat.streamReply(queryClient, conversation, outgoing),
  })
}

/** Gives a thumbs-up to one of the agent's replies, or reports a problem with it. */
export function useSendFeedback(conversation: ConversationParamsDto) {
  const chat = useChat()
  return useMutation({
    mutationFn: (
      input: Pick<MessageParamsDto, "agentMessageId"> & { feedback: MessageFeedbackInputDto },
    ) => chat.sendFeedback(conversation, input),
  })
}

/**
 * Tells the API that the card of an MCP App could not render, with what the browser saw: the
 * step that failed, whether the browser was online, and, when the sandbox page is what did not
 * load, what answers at its origin now. The API makes the probable cause of it.
 *
 * A failure is sent once: the cards of a conversation fail the same way behind a network that
 * blocks the sandbox origin. A report that cannot leave is not tried again by itself, since it
 * only helps us: the next card that fails the same way sends it. An
 * offline browser sends it once back online, as every mutation, so the caller says whether
 * the browser was online when the card failed.
 */
export function useReportMcpAppFailure(conversation: ConversationParamsDto) {
  const chat = useChat()
  return useMutation({
    mutationFn: async ({
      toolCallId,
      error,
      isOnline,
    }: {
      toolCallId: string
      error: McpAppMountError
      isOnline: boolean
    }) => {
      const { step, sandboxOrigin } = error
      // A blocked origin and a wrong setting of the install fail every card the same way, so
      // one report says it. An app that fails is its own case.
      const key = step === "app" ? `app:${toolCallId}` : `${step}:${sandboxOrigin ?? ""}`
      if (!chat.mcpAppSandbox.claimReport(key)) return
      const probe =
        step === "sandbox" && sandboxOrigin !== undefined
          ? await probeMcpAppSandbox(sandboxOrigin)
          : undefined
      try {
        await chat.reportMcpAppFailure(conversation, {
          toolCallId,
          step,
          probe,
          isOnline,
          sandboxOrigin,
        })
      } catch (error) {
        chat.mcpAppSandbox.releaseReport(key)
        throw error
      }
    },
    // Nothing shows this error, and nothing must: the card already failed.
    onError: () => {},
  })
}

/**
 * Opens a document a reply cites, in a new tab. The tab opens at once, while the click still
 * counts as the person's, and goes to the file once its short-lived URL arrives.
 */
export function useOpenDocument(conversation: ConversationParamsDto) {
  const chat = useChat()
  return useMutation({
    mutationFn: ({ documentId, tab }: { documentId: string; tab: Window | null }) =>
      openInTab(tab, () => chat.getDocumentUrl(conversation, documentId)),
  })
}

/** Opens the file a person attached to a message, in a new tab, as `useOpenDocument` does. */
export function useOpenAttachment(conversation: ConversationParamsDto) {
  const chat = useChat()
  return useMutation({
    mutationFn: ({
      attachmentDocumentId,
      tab,
    }: {
      attachmentDocumentId: string
      tab: Window | null
    }) => openInTab(tab, () => chat.getAttachmentUrl(conversation, attachmentDocumentId)),
  })
}
