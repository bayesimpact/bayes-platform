import { createFileRoute, notFound } from "@tanstack/react-router"
import { PageSkeleton } from "@/components/shared/PageSkeleton"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { loadMe } from "@/features/account"
import { loadSessionCategories, useSessionCategories } from "@/features/agent-settings"
import { useCurrentAgent } from "@/features/agents"
import { SafetyReviewPage, safetyReviewSearchSchema } from "@/features/safety-review"

/**
 * The safety review of an agent's sessions, at the path of the Studio of apps/web. It opens to
 * the people the platform granted it to on this agent, whatever their role: for anyone else, the
 * page is not found.
 */
export const Route = createFileRoute(
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/safety",
)({
  validateSearch: safetyReviewSearchSchema,
  loader: async ({ context }) => {
    const [{ user }] = await Promise.all([
      loadMe(context.queryClient),
      // The categories a session is looked for among: their failure is the page's, with a retry.
      loadSessionCategories(context.queryClient, context.historyAgent),
    ])
    if (!user.conversationReviewAgentIds.includes(context.agent.id)) throw notFound()
  },
  pendingComponent: PageSkeleton,
  errorComponent: RouteErrorState,
  component: SafetyReviewRoute,
})

function SafetyReviewRoute() {
  const { agent: foundAgent, historyAgent } = Route.useRouteContext()
  const agent = useCurrentAgent(foundAgent)
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const categories = useSessionCategories(historyAgent)
  return (
    <SafetyReviewPage
      // A page per agent: the session open in it never shows under another agent.
      key={agent.id}
      agent={historyAgent}
      agentName={agent.name}
      agentType={agent.type}
      categories={categories}
      search={search}
      onSearchChange={(changes) =>
        void navigate({ search: (previous) => ({ ...previous, ...changes }), replace: true })
      }
    />
  )
}
