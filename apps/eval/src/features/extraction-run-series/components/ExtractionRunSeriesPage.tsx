import {
  type AgentParamsDto,
  EVALUATION_EXTRACTION_RUN_DELETE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_UPDATE_PERMISSION,
  type ExtractionDatasetOutputDto,
  type ExtractionRunSeriesParamsDto,
} from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { PageContainer } from "@/components/shared/PageContainer"
import { RunSeriesFigures } from "@/components/shared/RunSeriesFigures"
import { RunSeriesPageHeader } from "@/components/shared/RunSeriesPageHeader"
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
 * A series of runs of an extraction agent: where it stands, the figures of its runs, and each
 * record with where it stands in each run, the least stable first. It follows a series under way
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
  const { data: stability } = useSuspenseQuery(
    extractionRunSeriesStabilityQueryOptions(seriesParams, page, {
      isRunning: series.status === "running",
    }),
  )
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
      <ExtractionSeriesRows
        rows={stability.rows}
        inputColumnIds={inputColumns.map((column) => column.id)}
        page={page}
        total={stability.total}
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
