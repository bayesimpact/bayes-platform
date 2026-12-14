import { TRACE_READ_PERMISSION } from "@bayes-platform/studio-contracts"
import { createFileRoute, notFound } from "@tanstack/react-router"
import { PageSkeleton } from "@/components/shared/PageSkeleton"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { useMe } from "@/features/account"
import { canUpdateAgent, useCurrentAgent } from "@/features/agents"
import { FeedbackPage, feedbackSearchSchema, loadAgentFeedback } from "@/features/feedback"

/**
 * The feedback people left on the replies of an agent, at the path of the Studio of apps/web.
 * The managers of a conversation agent read it: for anyone else, and for an extraction agent,
 * which gets no feedback, the page is not found.
 */
export const Route = createFileRoute("/_authenticated/o/$organizationId/p/$projectId/a/$agentId/f")(
  {
    validateSearch: feedbackSearchSchema,
    loader: async ({ context, params }) => {
      if (context.agent.type !== "conversation" || !canUpdateAgent(context.agent)) throw notFound()
      await loadAgentFeedback(context.queryClient, params)
    },
    pendingComponent: PageSkeleton,
    errorComponent: RouteErrorState,
    component: FeedbackRoute,
  },
)

function FeedbackRoute() {
  const { agent: foundAgent, historyAgent } = Route.useRouteContext()
  const agent = useCurrentAgent(foundAgent)
  const { rating } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { user } = useMe()
  return (
    <FeedbackPage
      agent={historyAgent}
      agentName={agent.name}
      agentType={agent.type}
      userId={user.id}
      canReviewConversations={user.conversationReviewAgentIds.includes(agent.id)}
      canViewTraces={user.globalPermissions.includes(TRACE_READ_PERMISSION)}
      projectPermissions={agent.project.permissions}
      rating={rating}
      onRatingChange={(next) =>
        void navigate({ search: (previous) => ({ ...previous, rating: next }), replace: true })
      }
    />
  )
}
