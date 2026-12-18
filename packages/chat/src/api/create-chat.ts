import type {
  AgentParamsDto,
  ConversationParamsDto,
  ConversationRoutes,
  MessageFeedbackInputDto,
  MessageParamsDto,
} from "@bayes-platform/chat-contracts"
import type { QueryClient } from "@tanstack/react-query"
import type { z } from "zod"
import type { OutgoingMessage } from "../chat-messages"
import type { ChatOptions } from "./chat-options"
import { createChatQueries } from "./queries"
import { createReplyStreams } from "./reply-streams"
import { streamReply } from "./stream-reply"
import { transcribeSpeech } from "./transcribe-speech"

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
    /** The short-lived URL of a document a reply cites. */
    getDocumentUrl: (conversation: ConversationParamsDto, documentId: string) => Promise<string>
    /** The short-lived URL of the spoken version of one of the agent's replies, read in `language`. */
    getReplySpeechUrl: (
      conversation: ConversationParamsDto,
      agentMessageId: string,
      language: string,
    ) => Promise<string>
    /** Turns a dictation to an agent into text, in the language the person speaks. */
    transcribeSpeech: (
      agent: AgentParamsDto,
      recording: Blob,
      language: string,
      signal: AbortSignal,
    ) => Promise<string>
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
    getDocumentUrl: async (conversation, documentId) => {
      const { url } = await options.api.apiRequest(options.routes.documents.getTemporaryUrl, {
        params: { ...conversation, documentId },
      })
      return url
    },
    getReplySpeechUrl: async (conversation, agentMessageId, language) => {
      const { url } = await options.api.apiRequest(options.routes.conversation.getReplySpeechUrl, {
        params: { ...conversation, agentMessageId },
        body: { language },
      })
      return url
    },
    transcribeSpeech: (agent, recording, language, signal) =>
      transcribeSpeech(options, agent, recording, language, signal),
    getAttachmentUrl: async (conversation, attachmentDocumentId) => {
      const { url } = await options.api.apiRequest(options.routes.conversation.getAttachmentUrl, {
        params: { ...conversation, attachmentDocumentId },
      })
      return url
    },
  }
}
