import { type AgentParamsDto, StudioFeedbackRoutes } from "@bayes-platform/studio-contracts"
import { queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { feedbackKeys } from "./keys"

/** The feedback people left on the replies of an agent, in the order the API gives it. */
export const agentFeedbackQueryOptions = (agent: AgentParamsDto) =>
  queryOptions({
    queryKey: feedbackKeys.agent(agent.agentId),
    queryFn: async ({ signal }) => {
      const { feedbacks } = await apiRequest(StudioFeedbackRoutes.getAllOfAgent, {
        params: agent,
        signal,
      })
      return feedbacks
    },
  })
