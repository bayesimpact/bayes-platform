import {
  type AgentParamsDto,
  EVALUATION_EXTRACTION_RUN_DELETE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_UPDATE_PERMISSION,
  type ExtractionDatasetOutputDto,
  type ExtractionRunSeriesParamsDto,
  type ExtractionRunSeriesRowDto,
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
import { percentOf } from "@/features/extraction-runs"
import { columnsOfRole } from "@/lib/extraction-columns"
import type { RunSeriesSearch } from "@/lib/run-series-search"
import { useCancelExtractionRunSeries, useDeleteExtractionRunSeries } from "../api/mutations"
import {
  extractionRunSeriesQueryOptions,
  extractionRunSeriesStabilityQueryOptions,
} from "../api/queries"
import { ExtractionSeriesRecordSheet } from "./ExtractionSeriesRecordSheet"
import { ExtractionSeriesRows } from "./ExtractionSeriesRows"

/** No row yet: the same list from one render to the next, which the table needs. */
const NO_ROWS: ExtractionRunSeriesRowDto[] = []

export type ExtractionRunSeriesPageProps = {
  agent: EvaluationAgent
  agentParams: AgentParamsDto
  /** The dataset the series asked: its name, for the way back, and its columns. */
  dataset: ExtractionDatasetOutputDto
  seriesParams: ExtractionRunSeriesParamsDto
  /** The page of its records and the record whose sheet is open, from the URL. */
  search: RunSeriesSearch
  onSearchChange: (search: RunSeriesSearch) => void
}

/**
 * A series of runs of an extraction agent: where it stands, the figures of its runs, its runs,
 * and each record with where it stands in each run, the least stable first. It follows a series under way
 * by itself.
 */
export function ExtractionRunSeriesPage({
  agent,
  agentParams,
  dataset,
  seriesParams,
  search,
  onSearchChange,
}: ExtractionRunSeriesPageProps) {
  const { i18n } = useLingui()
  const page = search.page ?? 0
  const { data: series } = useSuspenseQuery(extractionRunSeriesQueryOptions(seriesParams))
  // The figures, the same on every page: the first page's, which the loader read.
  const { data: stability } = useSuspenseQuery(
    extractionRunSeriesStabilityQueryOptions(seriesParams, 0),
  )
  // useQuery: another page of the records keeps the rows shown until its own arrive.
  const rowsPage = useQuery({
    ...extractionRunSeriesStabilityQueryOptions(seriesParams, page),
    placeholderData: keepPreviousData,
  })
  const { data: versions } = useSuspenseQuery(agentVersionsQueryOptions(agentParams))
  const cancelSeries = useCancelExtractionRunSeries(seriesParams)
  const deleteSeries = useDeleteExtractionRunSeries(seriesParams)
  const can = (permission: string) => hasProjectPermission(agent.project, permission)
  const inputColumns = columnsOfRole(dataset, "input")
  const fields = series.keyMapping
    .filter((entry) => entry.mode === "scored")
    .map((entry) => entry.agentOutputKey)
    .join(", ")
  return (
    <PageContainer isWide>
      <RunSeriesPageHeader
        agentParams={agentParams}
        dataset={dataset}
        series={series}
        agentName={agent.name}
        revision={series.agentSettings.revision}
        versions={versions}
        facts={
          <Trans comment="The fields of the agent the runs of a series compare with the dataset">
            Compared fields: {fields}
          </Trans>
        }
        cancelSeries={can(EVALUATION_EXTRACTION_RUN_UPDATE_PERMISSION) ? cancelSeries : null}
        deleteSeries={can(EVALUATION_EXTRACTION_RUN_DELETE_PERMISSION) ? deleteSeries : null}
      />
      <RunSeriesFigures
        stability={stability}
        formatFigure={(value) => percentOf(value, i18n.locale)}
        hint={<Trans>Over the match rate of each completed run.</Trans>}
      />
      <RunSeriesRuns
        agentParams={agentParams}
        datasetId={dataset.id}
        runs={series.runs}
        figureOf={(run) => {
          if (!run.summary) return "–"
          const perfectMatches = i18n.number(run.summary.perfectMatches)
          const total = i18n.number(run.summary.total)
          return (
            <Trans comment="How many records of a run of a series matched in every field, out of all">
              {perfectMatches} / {total} perfect matches
            </Trans>
          )
        }}
      />
      <ExtractionSeriesRows
        rows={rowsPage.data?.rows ?? NO_ROWS}
        inputColumnIds={inputColumns.map((column) => column.id)}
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
      <ExtractionSeriesRecordSheet
        seriesParams={seriesParams}
        recordKey={search.record ?? null}
        inputColumns={inputColumns}
        keyMapping={series.keyMapping}
        onClose={() => onSearchChange({ ...search, record: undefined })}
      />
    </PageContainer>
  )
}
