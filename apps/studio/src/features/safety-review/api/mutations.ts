import { type AgentParamsDto, StudioSafetyReviewRoutes } from "@bayes-platform/studio-contracts"
import { useMutation } from "@tanstack/react-query"
import { useRef } from "react"
import { apiRequest } from "@/lib/api-client"

/**
 * The session of the agent a person opens for a safety review, held by the component that calls
 * this hook, and gone with it. The API writes each read of this route to the activity log, so
 * the read is an action the person takes, not data to keep: a mutation, which runs once per
 * call. A query would read the session again on its own (a remount, the window's focus, an
 * invalidation, a visit served from its cache) and so log an opening nobody made, or show a
 * session with no line in the log. No cache keeps the session (`gcTime`).
 */
export function useReviewedSession(agent: AgentParamsDto) {
  // The id on its way, read when a call starts: two clicks in a row both start from one
  // render, before `isPending` shows there.
  const sessionIdOnItsWay = useRef<string | null>(null)
  const opening = useMutation({
    mutationFn: (agentSessionId: string) =>
      apiRequest(StudioSafetyReviewRoutes.getSession, { params: { ...agent, agentSessionId } }),
    onSettled: (_session, _error, agentSessionId) => {
      if (sessionIdOnItsWay.current === agentSessionId) sessionIdOnItsWay.current = null
    },
    gcTime: 0,
  })
  return {
    /** The session the person asked for last: open, on its way, or not found. */
    sessionId: opening.variables,
    /** That session, once the API answered. */
    session: opening.data,
    isOpening: opening.isPending,
    hasFailed: opening.isError,
    /** Opens a session: one read, and one line in the activity log, per call. */
    open: (agentSessionId: string) => {
      // Asking twice for the session on its way is one opening, not two.
      if (sessionIdOnItsWay.current === agentSessionId) return
      sessionIdOnItsWay.current = agentSessionId
      opening.mutate(agentSessionId)
    },
  }
}
