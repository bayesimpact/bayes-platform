import { loaderStaleTime } from "@bayes-platform/frontend-lib"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, notFound } from "@tanstack/react-router"
import { PageSkeleton } from "@/components/shared/PageSkeleton"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { hasAgentAnalytics, useCurrentAgent } from "@/features/agents"
import {
  AnalyticsPage,
  analyticsSearchSchema,
  loadAgentAnalytics,
  periodOf,
} from "@/features/analytics"
import { agentVersionsQueryOptions } from "@/features/conversation"
import { orNotFound } from "@/lib/not-found"

/**
 * The analytics of an agent's conversations, at the path of the Studio of apps/web. The people
 * who may read them open it, for a conversation agent of a project with the analytics: for
 * anyone else, and for an extraction agent, the page is not found.
 */
export const Route = createFileRoute(
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/analytics",
)({
  validateSearch: analyticsSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, params, deps }) => {
    if (!hasAgentAnalytics(context.agent)) throw notFound()
    // The period is read from today once, here: the page shows the days the loader asked.
    const period = periodOf(deps, new Date())
    await Promise.all([
      loadAgentAnalytics(context.queryClient, params, period.bounds),
      orNotFound(() =>
        context.queryClient.query({
          ...agentVersionsQueryOptions(params),
          staleTime: loaderStaleTime,
        }),
      ),
    ])
    return period
  },
  pendingComponent: PageSkeleton,
  errorComponent: RouteErrorState,
  component: AnalyticsRoute,
})

function AnalyticsRoute() {
  const { agent: foundAgent, historyAgent } = Route.useRouteContext()
  const agent = useCurrentAgent(foundAgent)
  const period = Route.useLoaderData()
  const navigate = Route.useNavigate()
  const { data: versions } = useSuspenseQuery(agentVersionsQueryOptions(historyAgent))
  return (
    <AnalyticsPage
      agent={historyAgent}
      agentName={agent.name}
      agentType={agent.type}
      // The ranking of the categories shows for an agent that sorts its conversations into some.
      hasCategories={versions.some((version) => version.projectAgentSessionCategoryIds.length > 0)}
      range={period.range}
      days={period.days}
      today={period.today}
      bounds={period.bounds}
      onSearchChange={(changes) =>
        void navigate({ search: (previous) => ({ ...previous, ...changes }), replace: true })
      }
    />
  )
}
