import {
  conversationParamsSchema,
  conversationRoutesAt,
  replyStreamEventSchema,
} from "@bayes-platform/chat-contracts"
import { defineSchemaRoute, defineStreamRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { AGENT_PATH, agentParamsSchema, PROJECT_PATH } from "../common/params.dto"
import {
  createConversationInputSchema,
  createdConversationOutputSchema,
  messageRevisionOutputSchema,
  playgroundReplyInputSchema,
} from "./conversations.dto"

const chatRoutes = conversationRoutesAt(PROJECT_PATH, "playground")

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
}
