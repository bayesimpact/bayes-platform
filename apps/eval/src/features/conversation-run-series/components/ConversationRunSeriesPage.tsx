import {
  type AgentParamsDto,
  type ConversationRunSeriesParamsDto,
  EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION,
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
import { scoreOf } from "@/features/conversation-runs"
import type { RunSeriesSearch } from "@/lib/run-series-search"
import { useCancelConversationRunSeries, useDeleteConversationRunSeries } from "../api/mutations"
import {
  conversationRunSeriesQueryOptions,
  conversationRunSeriesStabilityQueryOptions,
} from "../api/queries"
import { ConversationSeriesRecordSheet } from "./ConversationSeriesRecordSheet"
import { ConversationSeriesRows } from "./ConversationSeriesRows"

export type ConversationRunSeriesPageProps = {
  agent: EvaluationAgent
  agentParams: AgentParamsDto
  /** The dataset the series asked, and its name, for the way back. */
  dataset: { id: string; name: string }
  seriesParams: ConversationRunSeriesParamsDto
  /** The page of its records and the record whose sheet is open, from the URL. */
  search: RunSeriesSearch
  onSearchChange: (search: RunSeriesSearch) => void
}

/**
 * A series of runs of a conversation agent: where it stands, the figures of its runs, and each
 * record with the score each run gave it, the least stable first. It follows a series under way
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
  const { data: stability } = useSuspenseQuery(
    conversationRunSeriesStabilityQueryOptions(seriesParams, page, {
      isRunning: series.status === "running",
    }),
  )
  const { data: versions } = useSuspenseQuery(agentVersionsQueryOptions(agentParams))
  const cancelSeries = useCancelConversationRunSeries(seriesParams)
  const deleteSeries = useDeleteConversationRunSeries(seriesParams)
  const can = (permission: string) => hasProjectPermission(agent.project, permission)
  const judgeModel = series.judgeModel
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
      <ConversationSeriesRows
        rows={stability.rows}
        page={page}
        total={stability.total}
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
