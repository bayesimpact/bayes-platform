import { loaderStaleTime } from "@bayes-platform/frontend-lib"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import type { QueryClient } from "@tanstack/react-query"
import { orNotFound } from "@/lib/not-found"
import { agentFeedbackQueryOptions } from "./api/queries"

/** Loads the feedback on an agent's replies; a person who may not read it finds no page. */
export function loadAgentFeedback(queryClient: QueryClient, agent: AgentParamsDto) {
  return orNotFound(() =>
    queryClient.query({ ...agentFeedbackQueryOptions(agent), staleTime: loaderStaleTime }),
  )
}
