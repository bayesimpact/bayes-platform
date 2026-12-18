import {
  conversationParamsSchema,
  conversationRoutesAt,
  presignSpeechInputSchema,
  presignSpeechOutputSchema,
  replySpeechInputSchema,
  replySpeechParamsSchema,
  replyStreamEventSchema,
  speechAvailabilityOutputSchema,
  speechParamsSchema,
  temporaryUrlOutputSchema,
  transcribeSpeechInputSchema,
  transcribeSpeechOutputSchema,
} from "@bayes-platform/chat-contracts"
import { defineSchemaRoute, defineStreamRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { AGENT_PATH, agentParamsSchema, PROJECT_PATH } from "../common/params.dto"
import {
  createConversationInputSchema,
  createdConversationOutputSchema,
  messageRevisionOutputSchema,
  playgroundReplyInputSchema,
  playgroundSpeechQuerySchema,
} from "./conversations.dto"

const chatRoutes = conversationRoutesAt(PROJECT_PATH, "playground")
const SPEECH_PATH = `${AGENT_PATH}/speech` as const

/**
 * A person's playground conversations with a conversation agent: the app starts them, and the
 * chat's routes read and send their messages.
 */
export const StudioConversationsRoutes = {
  createOne: defineSchemaRoute({
    method: "post",
    path: `${AGENT_PATH}/conversation-agent-sessions/playground/create`,
    params: agentParamsSchema,
    body: createConversationInputSchema,
    response: createdConversationOutputSchema,
  }),
  ...chatRoutes,
  /**
   * The settings revision that wrote each message of a conversation: the route of `getMessages`,
   * read a second time for the one field the chat's schema of a message leaves out.
   */
  getMessageRevisions: defineSchemaRoute({
    method: "post",
    path: `${AGENT_PATH}/agent-sessions/playground/:agentSessionId/messages`,
    params: conversationParamsSchema,
    response: z.array(messageRevisionOutputSchema),
  }),
  /**
   * The stream of a reply, as `streamReply`, with the settings revision the reply runs with:
   * what a playground adds to a message. The chat sends `streamReply`, and the app's API client
   * sends this route in its place (`features/conversation/chat.ts`).
   */
  streamReplyAtRevision: defineStreamRoute({
    method: "post",
    path: `${AGENT_PATH}/agent-sessions/playground/:agentSessionId/stream`,
    params: conversationParamsSchema,
    body: playgroundReplyInputSchema,
    event: replyStreamEventSchema,
  }),
  /*
   * The speech routes of the chat, at the same paths, with the settings revision whose voice they
   * use in the query. The chat sends its own routes, and the app's API client sends these in
   * their place (`features/conversation/chat.ts`).
   */
  getSpeechAvailabilityAtRevision: defineSchemaRoute({
    method: "get",
    path: SPEECH_PATH,
    params: agentParamsSchema,
    query: playgroundSpeechQuerySchema,
    response: speechAvailabilityOutputSchema,
  }),
  presignSpeechAtRevision: defineSchemaRoute({
    method: "post",
    path: `${SPEECH_PATH}/presign`,
    params: agentParamsSchema,
    query: playgroundSpeechQuerySchema,
    body: presignSpeechInputSchema,
    response: presignSpeechOutputSchema,
  }),
  transcribeSpeechAtRevision: defineSchemaRoute({
    method: "post",
    path: `${SPEECH_PATH}/:speechDocumentId/transcription`,
    params: speechParamsSchema,
    query: playgroundSpeechQuerySchema,
    body: transcribeSpeechInputSchema,
    response: transcribeSpeechOutputSchema,
  }),
  getReplySpeechUrlAtRevision: defineSchemaRoute({
    method: "post",
    path: `${AGENT_PATH}/agent-sessions/playground/:agentSessionId/messages/:agentMessageId/speech`,
    params: replySpeechParamsSchema,
    query: playgroundSpeechQuerySchema,
    body: replySpeechInputSchema,
    response: temporaryUrlOutputSchema,
  }),
}
