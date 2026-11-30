import { agentParamsSchema } from "@bayes-platform/chat-contracts"
import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { AGENT_PATH } from "../common/params.dto"
import {
  agentSessionParamsSchema,
  conversationSessionOutputSchema,
  deletionOutputSchema,
  extractionRunOutputSchema,
} from "./agent-sessions.dto"

const conversationsPath = `${AGENT_PATH}/conversation-agent-sessions/playground`
const extractionRunsPath = `${AGENT_PATH}/extraction-agent-sessions/playground`

/**
 * The signed-in person's playground sessions with an agent: the routes the Studio of apps/web
 * calls. The lists are POST routes there, and stay so.
 */
export const StudioAgentSessionsRoutes = {
  getConversations: defineSchemaRoute({
    method: "post",
    path: conversationsPath,
    params: agentParamsSchema,
    response: z.array(conversationSessionOutputSchema),
  }),
  deleteConversation: defineSchemaRoute({
    method: "post",
    path: `${conversationsPath}/:agentSessionId/delete`,
    params: agentSessionParamsSchema,
    response: deletionOutputSchema,
  }),
  getExtractionRuns: defineSchemaRoute({
    method: "post",
    path: extractionRunsPath,
    params: agentParamsSchema,
    response: z.array(extractionRunOutputSchema),
  }),
  deleteExtractionRun: defineSchemaRoute({
    method: "post",
    path: `${extractionRunsPath}/:agentSessionId/delete`,
    params: agentSessionParamsSchema,
    response: deletionOutputSchema,
  }),
}
