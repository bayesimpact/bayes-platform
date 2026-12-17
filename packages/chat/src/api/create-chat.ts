import type {
  ConversationParamsDto,
  ConversationRoutes,
  McpAppFailureInputDto,
  MessageFeedbackInputDto,
  MessageParamsDto,
} from "@bayes-platform/chat-contracts"
import type { QueryClient } from "@tanstack/react-query"
import type { z } from "zod"
import type { OutgoingMessage } from "../chat-messages"
import type { ChatOptions } from "./chat-options"
import { createMcpAppSandboxHealth, type McpAppSandboxHealth } from "./mcp-app-sandbox-health"
import { createChatQueries } from "./queries"
import { createReplyStreams } from "./reply-streams"
import { streamReply } from "./stream-reply"

/** The chat of an app: its queries, its calls to the API and the state of the replies it streams. */
export type Chat = ReturnType<typeof createChatQueries> &
  Pick<ChatOptions, "host" | "mcpAppSandboxOrigin" | "speechLanguageOf" | "texts"> & {
    stopReplyStream: (agentSessionId: string) => void
    /**
     * Sends a message and streams the replies into the conversation's messages in the query cache.
     * Resolves once the stream is over, whatever way it ended.
     */
    streamReply: (
      queryClient: QueryClient,
      conversation: ConversationParamsDto,
      outgoing: OutgoingMessage,
    ) => Promise<void>
    /** Gives a thumbs-up to one of the agent's replies, or reports a problem with it. */
    sendFeedback: (
      conversation: ConversationParamsDto,
      input: Pick<MessageParamsDto, "agentMessageId"> & { feedback: MessageFeedbackInputDto },
    ) => Promise<
      z.output<ConversationRoutes["createMessageFeedback"]["schemas"]["response"]>["data"]
    >
    /** Tells the API that the card of an MCP App could not render, with what the browser saw. */
    reportMcpAppFailure: (
      conversation: ConversationParamsDto,
      failure: McpAppFailureInputDto,
    ) => Promise<z.output<ConversationRoutes["reportMcpAppFailure"]["schemas"]["response"]>["data"]>
    /** Whether the sandbox of MCP App cards loads in this browser, as the cards found so far. */
    mcpAppSandbox: McpAppSandboxHealth
    /** The short-lived URL of a document a reply cites. */
    getDocumentUrl: (conversation: ConversationParamsDto, documentId: string) => Promise<string>
    /** The short-lived URL of the file a person attached to a message. */
    getAttachmentUrl: (
      conversation: ConversationParamsDto,
      attachmentDocumentId: string,
    ) => Promise<string>
  }

/** Creates the one chat of an app, which its `ChatProvider` gives to the hooks under it. */
export function createChat(options: ChatOptions): Chat {
  const replyStreams = createReplyStreams()
  const queries = createChatQueries(options, replyStreams)
  const context = { options, replyStreams, messagesQueryOptions: queries.messagesQueryOptions }
  return {
    ...queries,
    host: options.host,
    mcpAppSandboxOrigin: options.mcpAppSandboxOrigin,
    speechLanguageOf: options.speechLanguageOf,
    texts: options.texts,
    stopReplyStream: replyStreams.stop,
    streamReply: (queryClient, conversation, outgoing) =>
      streamReply(context, queryClient, conversation, outgoing),
    sendFeedback: (conversation, { agentMessageId, feedback }) =>
      options.api.apiRequest(options.routes.conversation.createMessageFeedback, {
        params: { ...conversation, agentMessageId },
        body: feedback,
      }),
    reportMcpAppFailure: (conversation, failure) =>
      options.api.apiRequest(options.routes.conversation.reportMcpAppFailure, {
        params: conversation,
        body: failure,
      }),
    mcpAppSandbox: createMcpAppSandboxHealth(),
    getDocumentUrl: async (conversation, documentId) => {
      const { url } = await options.api.apiRequest(options.routes.documents.getTemporaryUrl, {
        params: { ...conversation, documentId },
      })
      return url
    },
    getAttachmentUrl: async (conversation, attachmentDocumentId) => {
      const { url } = await options.api.apiRequest(options.routes.conversation.getAttachmentUrl, {
        params: { ...conversation, attachmentDocumentId },
      })
      return url
    },
  }
}
