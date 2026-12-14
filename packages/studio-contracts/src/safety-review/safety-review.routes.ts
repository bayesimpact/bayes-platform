import { agentParamsSchema } from "@bayes-platform/chat-contracts"
import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { AGENT_PATH } from "../common/params.dto"
import {
  reviewedSessionOutputSchema,
  reviewedSessionParamsSchema,
  reviewSessionsOutputSchema,
  reviewSessionsQuerySchema,
} from "./safety-review.dto"

/**
 * The safety review of an agent's sessions, for the people the platform granted it to on that
 * agent, whatever their role. Every session opened is recorded in the activity log.
 */
export const StudioSafetyReviewRoutes = {
  /** A session of the agent, whoever had it: `agent.conversation.review` on the agent. */
  getSession: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/conversation-review/:agentSessionId`,
    params: reviewedSessionParamsSchema,
    response: reviewedSessionOutputSchema,
  }),
  /** The sessions of the agent a category tagged, or those no category did, by page. */
  listSessions: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/conversation-review/sessions`,
    params: agentParamsSchema,
    query: reviewSessionsQuerySchema,
    response: reviewSessionsOutputSchema,
  }),
}
