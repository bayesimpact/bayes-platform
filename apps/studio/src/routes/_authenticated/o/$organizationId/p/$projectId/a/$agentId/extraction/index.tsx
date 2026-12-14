import { createFileRoute, redirect } from "@tanstack/react-router"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { useCurrentAgent } from "@/features/agents"
import { loadNewExtraction, NewExtraction, NewExtractionSkeleton } from "@/features/extraction"
import { ExtractionPlayground } from "@/routes/-components/ExtractionPlayground"

/** A new extraction with an extraction agent. A conversation agent opens a new conversation. */
export const Route = createFileRoute(
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/extraction/",
)({
  beforeLoad: ({ context, params }) => {
    if (context.agent.type === "conversation") {
      throw redirect({ to: "/o/$organizationId/p/$projectId/a/$agentId", params, replace: true })
    }
  },
  loader: ({ context, params }) => loadNewExtraction(context.queryClient, params),
  pendingComponent: NewExtractionSkeleton,
  errorComponent: RouteErrorState,
  component: NewExtractionRoute,
})

function NewExtractionRoute() {
  const { agent: foundAgent, historyAgent } = Route.useRouteContext()
  const agent = useCurrentAgent(foundAgent)
  const params = Route.useParams()
  return (
    <ExtractionPlayground agent={agent} agentParams={historyAgent} isStartingRuns>
      {/* Another agent's page starts afresh, with no upload of the previous one in progress. */}
      <NewExtraction key={params.agentId} agent={params} agentName={agent.name} />
    </ExtractionPlayground>
  )
}
