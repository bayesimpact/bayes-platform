import { agentParamsSchema } from "@bayes-platform/chat-contracts"
import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { AGENT_PATH } from "../common/params.dto"
import { messageFeedbacksOutputSchema } from "./feedback.dto"

export const StudioFeedbackRoutes = {
  /**
   * The feedback people left on the replies of an agent, in its live channels and its
   * playground: `project.agent_message_feedback.read` on the project.
   */
  getAllOfAgent: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/feedbacks`,
    params: agentParamsSchema,
    response: messageFeedbacksOutputSchema,
  }),
}
