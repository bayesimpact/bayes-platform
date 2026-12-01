import {
  type AgentParamsDto,
  REVIEW_SESSIONS_PAGE_SIZE,
  StudioSafetyReviewRoutes,
} from "@bayes-platform/studio-contracts"
import { keepPreviousData, queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { safetyReviewKeys } from "./keys"

/**
 * A session of the agent, opened for a safety review. Opening it is recorded in the activity
 * log, so it is read once and kept: reading it again must not record another opening.
 */
export const reviewedSessionQueryOptions = (agent: AgentParamsDto, agentSessionId: string) =>
  queryOptions({
    queryKey: safetyReviewKeys.session(agent.agentId, agentSessionId),
    queryFn: ({ signal }) =>
      apiRequest(StudioSafetyReviewRoutes.getSession, {
        params: { ...agent, agentSessionId },
        signal,
      }),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  })

/** A page of the sessions of the agent a category tagged, which stays on screen while the next loads. */
export const reviewSessionsQueryOptions = (
  agent: AgentParamsDto,
  categoryId: string,
  page: number,
) =>
  queryOptions({
    queryKey: safetyReviewKeys.sessions(agent.agentId, categoryId, page),
    queryFn: ({ signal }) =>
      apiRequest(StudioSafetyReviewRoutes.listSessions, {
        params: agent,
        query: { categoryId, page, limit: REVIEW_SESSIONS_PAGE_SIZE },
        signal,
      }),
    placeholderData: keepPreviousData,
  })
