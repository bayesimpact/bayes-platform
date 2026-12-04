import { TRACE_READ_PERMISSION } from "@bayes-platform/studio-contracts"
import { createFileRoute } from "@tanstack/react-router"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { useMe } from "@/features/account"
import { requireAgentType, useCurrentAgent } from "@/features/agents"
import { ExtractionRunView, ExtractionSkeleton, loadExtractionRun } from "@/features/extraction"
import { uuidParams } from "@/lib/not-found"
import { ExtractionPlayground } from "@/routes/-components/ExtractionPlayground"

/** The extraction of one document: the agent reading it, then the fields it filled in. */
export const Route = createFileRoute(
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/extraction/runs/$extractionRunId",
)({
  params: { parse: uuidParams("extractionRunId") },
  beforeLoad: ({ context }) => requireAgentType(context.agent, "extraction"),
  loader: ({ context, params }) => loadExtractionRun(context.queryClient, params),
  pendingComponent: ExtractionSkeleton,
  errorComponent: RouteErrorState,
  component: ExtractionRunRoute,
})

function ExtractionRunRoute() {
  const { agent: foundAgent, historyAgent } = Route.useRouteContext()
  const studioAgent = useCurrentAgent(foundAgent)
  const { extractionRunId, ...agent } = Route.useParams()
  const { user } = useMe()
  return (
    <ExtractionPlayground agent={studioAgent} agentParams={historyAgent}>
      <ExtractionRunView
        key={extractionRunId}
        agent={agent}
        runId={extractionRunId}
        canViewTraces={user.globalPermissions.includes(TRACE_READ_PERMISSION)}
      />
    </ExtractionPlayground>
  )
}
