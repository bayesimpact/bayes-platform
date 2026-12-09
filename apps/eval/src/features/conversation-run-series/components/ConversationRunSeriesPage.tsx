import {
  type AgentParamsDto,
  type ConversationDatasetOutputDto,
  type ConversationRunSeriesParamsDto,
  type ConversationRunSeriesRowDto,
  EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION,
} from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { keepPreviousData, useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { PageContainer } from "@/components/shared/PageContainer"
import { RunSeriesFigures } from "@/components/shared/RunSeriesFigures"
import { RunSeriesPageHeader } from "@/components/shared/RunSeriesPageHeader"
import { RunSeriesRuns } from "@/components/shared/RunSeriesRuns"
import {
  agentVersionsQueryOptions,
  type EvaluationAgent,
  hasProjectPermission,
} from "@/features/agents"
import { scoreOf } from "@/features/conversation-runs"
import { subsetOf } from "@/lib/dataset-subsets"
import type { RunSeriesSearch } from "@/lib/run-series-search"
import { useCancelConversationRunSeries, useDeleteConversationRunSeries } from "../api/mutations"
import {
  conversationRunSeriesQueryOptions,
  conversationRunSeriesStabilityQueryOptions,
} from "../api/queries"
import { ConversationSeriesRecordSheet } from "./ConversationSeriesRecordSheet"
import { ConversationSeriesRows } from "./ConversationSeriesRows"

/** No row yet: the same list from one render to the next, which the table needs. */
const NO_ROWS: ConversationRunSeriesRowDto[] = []

export type ConversationRunSeriesPageProps = {
  agent: EvaluationAgent
  agentParams: AgentParamsDto
  /** The dataset the series asked, its name and its subsets, which name the records it asked. */
  dataset: Pick<ConversationDatasetOutputDto, "id" | "name" | "subsets">
  seriesParams: ConversationRunSeriesParamsDto
  /** The page of its records and the record whose sheet is open, from the URL. */
  search: RunSeriesSearch
  onSearchChange: (search: RunSeriesSearch) => void
}

/**
 * A series of runs of a conversation agent: where it stands, the figures of its runs, its runs,
 * and each record with the score each run gave it, the least stable first. It follows a series under way
 * by itself.
 */
export function ConversationRunSeriesPage({
  agent,
  agentParams,
  dataset,
  seriesParams,
  search,
  onSearchChange,
}: ConversationRunSeriesPageProps) {
  const { i18n } = useLingui()
  const page = search.page ?? 0
  const { data: series } = useSuspenseQuery(conversationRunSeriesQueryOptions(seriesParams))
  // The figures, the same on every page: the first page's, which the loader read.
  const { data: stability } = useSuspenseQuery(
    conversationRunSeriesStabilityQueryOptions(seriesParams, 0),
  )
  // useQuery: another page of the records keeps the rows shown until its own arrive.
  const rowsPage = useQuery({
    ...conversationRunSeriesStabilityQueryOptions(seriesParams, page),
    placeholderData: keepPreviousData,
  })
  const { data: versions } = useSuspenseQuery(agentVersionsQueryOptions(agentParams))
  const cancelSeries = useCancelConversationRunSeries(seriesParams)
  const deleteSeries = useDeleteConversationRunSeries(seriesParams)
  const can = (permission: string) => hasProjectPermission(agent.project, permission)
  const judgeModel = series.judgeModel
  // A series of one subset names it. A subset deleted takes its series with it, but the cached
  // list may lack it a moment first: a dash then, never the whole dataset.
  const subsetName =
    series.subsetId === null ? null : (subsetOf(dataset.subsets, series.subsetId)?.name ?? "–")
  return (
    <PageContainer isWide>
      <RunSeriesPageHeader
        agentParams={agentParams}
        dataset={dataset}
        subsetName={subsetName}
        series={series}
        agentName={agent.name}
        revision={series.agentSettings.revision}
        versions={versions}
        facts={
          <Trans comment="The model that graded the answers of a series">Judge: {judgeModel}</Trans>
        }
        cancelSeries={can(EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION) ? cancelSeries : null}
        deleteSeries={can(EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION) ? deleteSeries : null}
      />
      <RunSeriesFigures
        stability={stability}
        formatFigure={(value) => scoreOf(value, i18n.locale)}
        hint={<Trans>Over the average score of each completed run.</Trans>}
      />
      <RunSeriesRuns
        agentParams={agentParams}
        datasetId={dataset.id}
        runs={series.runs}
        figureOf={(run) =>
          run.summary?.averageScore == null ? "–" : scoreOf(run.summary.averageScore, i18n.locale)
        }
      />
      <ConversationSeriesRows
        rows={rowsPage.data?.rows ?? NO_ROWS}
        page={page}
        total={rowsPage.data?.total ?? stability.total}
        isLoading={rowsPage.isPending}
        isRefreshing={rowsPage.isPlaceholderData}
        hasFailed={rowsPage.isError}
        onRetry={() => void rowsPage.refetch()}
        onPageChange={(next) => onSearchChange({ ...search, page: next })}
        openKey={search.record ?? null}
        onOpen={(key) => onSearchChange({ ...search, record: key })}
      />
      <ConversationSeriesRecordSheet
        seriesParams={seriesParams}
        recordKey={search.record ?? null}
        onClose={() => onSearchChange({ ...search, record: undefined })}
      />
    </PageContainer>
  )
}
