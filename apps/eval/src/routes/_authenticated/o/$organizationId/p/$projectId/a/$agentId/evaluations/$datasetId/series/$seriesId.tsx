import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, notFound } from "@tanstack/react-router"
import { EvaluationPageSkeleton } from "@/components/shared/EvaluationPageSkeleton"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { requireEvaluationAgent } from "@/features/agents"
import {
  conversationDatasetOfProjectQueryOptions,
  loadConversationDatasets,
} from "@/features/conversation-datasets"
import {
  ConversationRunSeriesPage,
  conversationRunSeriesParamsOf,
  loadConversationRunSeries,
} from "@/features/conversation-run-series"
import { loadConversationRuns } from "@/features/conversation-runs"
import {
  extractionDatasetOfProjectQueryOptions,
  loadExtractionDatasets,
} from "@/features/extraction-datasets"
import {
  ExtractionRunSeriesPage,
  extractionRunSeriesParamsOf,
  loadExtractionRunSeries,
} from "@/features/extraction-run-series"
import { loadExtractionRuns } from "@/features/extraction-runs"
import { uuidParams } from "@/lib/not-found"
import { runSeriesSearchSchema } from "@/lib/run-series-search"

/**
 * A series of runs of the agent on a dataset: the figures of its runs, and how stable each record
 * is from one run to another. `page` is the page of its records, and `record` the key of the
 * record whose sheet is open.
 */
export const Route = createFileRoute(
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId/series/$seriesId",
)({
  params: { parse: uuidParams("datasetId", "seriesId") },
  validateSearch: runSeriesSearchSchema,
  beforeLoad: ({ context }) => requireEvaluationAgent(context.agent),
  loaderDeps: ({ search }) => ({ page: search.page, record: search.record }),
  loader: async ({ context, params, deps }) => {
    const owner = { datasetId: params.datasetId, agentId: params.agentId }
    // The sidebar lists the dataset's runs, and the version of the series opens the agent's.
    const [isOfDataset] = await Promise.all(
      context.agent.type === "conversation"
        ? [
            loadConversationRunSeries(
              context.queryClient,
              conversationRunSeriesParamsOf(params, params.seriesId),
              owner,
              deps,
            ),
            loadConversationDatasets(context.queryClient, params),
            loadConversationRuns(context.queryClient, params),
          ]
        : [
            loadExtractionRunSeries(
              context.queryClient,
              extractionRunSeriesParamsOf(params, params.seriesId),
              owner,
              deps,
            ),
            loadExtractionDatasets(context.queryClient, params),
            loadExtractionRuns(context.queryClient, params),
          ],
    )
    if (!isOfDataset) throw notFound()
  },
  pendingComponent: () => <EvaluationPageSkeleton isWide hasFigures />,
  errorComponent: RouteErrorState,
  component: RunSeriesRoute,
})

function RunSeriesRoute() {
  const { agent } = Route.useRouteContext()
  return agent.type === "conversation" ? <ConversationSeriesRoute /> : <ExtractionSeriesRoute />
}

function ConversationSeriesRoute() {
  const { agent } = Route.useRouteContext()
  const params = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data: dataset } = useSuspenseQuery(
    conversationDatasetOfProjectQueryOptions(params, params.datasetId),
  )
  // The loader found the series' dataset: it is missing only while its deletion leaves the page.
  if (!dataset) throw notFound()
  return (
    <ConversationRunSeriesPage
      agent={agent}
      agentParams={params}
      dataset={dataset}
      seriesParams={conversationRunSeriesParamsOf(params, params.seriesId)}
      search={search}
      // Another page, or another record open, replaces the one in the URL.
      onSearchChange={(next) => void navigate({ search: next, replace: true })}
    />
  )
}

function ExtractionSeriesRoute() {
  const { agent } = Route.useRouteContext()
  const params = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data: dataset } = useSuspenseQuery(
    extractionDatasetOfProjectQueryOptions(params, params.datasetId),
  )
  // The loader found the series' dataset: it is missing only while its deletion leaves the page.
  if (!dataset) throw notFound()
  return (
    <ExtractionRunSeriesPage
      agent={agent}
      agentParams={params}
      dataset={dataset}
      seriesParams={extractionRunSeriesParamsOf(params, params.seriesId)}
      search={search}
      // Another page, or another record open, replaces the one in the URL.
      onSearchChange={(next) => void navigate({ search: next, replace: true })}
    />
  )
}
