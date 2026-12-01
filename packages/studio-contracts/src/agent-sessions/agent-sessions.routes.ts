import { agentParamsSchema } from "@bayes-platform/chat-contracts"
import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { AGENT_PATH } from "../common/params.dto"
import { csvExtractionRunDetailOutputSchema } from "../extractions/extractions.dto"
import {
  agentSessionParamsSchema,
  conversationSessionOutputSchema,
  conversationSubSessionOutputSchema,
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
  /**
   * The sub-sessions of a playground conversation, one per relay sub-agent that fills a form
   * in: the parent agent and its session name the conversation.
   */
  getSubSessions: defineSchemaRoute({
    method: "post",
    path: `${conversationsPath}/:agentSessionId/sub-sessions`,
    params: agentSessionParamsSchema,
    response: z.array(conversationSubSessionOutputSchema),
  }),
  /** The person's own playground extractions of a CSV file by an extraction agent. */
  getCsvExtractionRuns: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/csv-extraction-runs/playground`,
    params: agentParamsSchema,
    response: z.array(csvExtractionRunDetailOutputSchema),
  }),
  deleteExtractionRun: defineSchemaRoute({
    method: "post",
    path: `${extractionRunsPath}/:agentSessionId/delete`,
    params: agentSessionParamsSchema,
    response: deletionOutputSchema,
  }),
}
