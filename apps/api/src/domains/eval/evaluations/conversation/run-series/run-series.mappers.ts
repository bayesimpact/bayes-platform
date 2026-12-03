import type {
  ConversationRunSeriesOutputDto,
  ConversationRunSeriesRecordOutputDto,
  ConversationRunSeriesStabilityOutputDto,
} from "@bayes-platform/eval-contracts"
import { InternalServerErrorException } from "@nestjs/common"
import type { EndpointRequestWithEvaluationConversationRunSeries } from "@/common/context/request.interface"
import type { AppConfig } from "@/config/app-config"
import type { EvaluationConversationRunSeriesService } from "@/domains/evaluations/conversation/run-series/evaluation-conversation-run-series.service"
import { runSeriesStatusOf } from "@/domains/evaluations/run-series/run-series-stability"
import { toConversationRunRecordDto } from "../runs/run.mappers"

type ConversationRunSeries =
  EndpointRequestWithEvaluationConversationRunSeries["evaluationConversationRunSeries"]

type ConversationRunSeriesStability = Awaited<
  ReturnType<EvaluationConversationRunSeriesService["getStability"]>
>

type ConversationRecordAcrossRuns = Awaited<
  ReturnType<EvaluationConversationRunSeriesService["getRecordAcrossRuns"]>
>

/** The place of a run in its series: every run of a series has one. */
function positionOf(run: ConversationRunSeries["runs"][number]): number {
  if (run.seriesPosition === null) {
    throw new InternalServerErrorException(`Run ${run.id} of a series has no position`)
  }
  return run.seriesPosition
}

/**
 * A series, with the fields Evaluation reads: its status comes from its runs, which come in
 * position order, as the context resolver and `listSeries` load them.
 */
export function toConversationRunSeriesDto(
  series: Omit<ConversationRunSeries, "datasetRecordIds">,
): ConversationRunSeriesOutputDto {
  return {
    id: series.id,
    evaluationConversationDatasetId: series.evaluationConversationDatasetId,
    subsetId: series.evaluationConversationDatasetSubsetId,
    agentId: series.agentId,
    agentSettings: { revision: series.agentSettings.revision },
    repetitions: series.repetitions,
    judgeModel: series.judgeModel,
    description: series.description,
    status: runSeriesStatusOf(series.runs.map((run) => run.status)),
    runs: series.runs.map((run) => ({
      id: run.id,
      position: positionOf(run),
      status: run.status,
      summary: run.summary,
    })),
    createdAt: series.createdAt.getTime(),
  }
}

/** The stability of a series, with one page of its rows. */
export function toConversationRunSeriesStabilityDto(
  stability: ConversationRunSeriesStability,
): ConversationRunSeriesStabilityOutputDto {
  return {
    completedRuns: stability.completedRuns,
    totalRuns: stability.totalRuns,
    figures: stability.figures,
    stableRecords: stability.stableRecords,
    totalRecords: stability.totalRecords,
    rows: stability.rows.map((row) => ({
      key: row.key,
      input: row.input,
      scores: row.scores.map((score) => ({
        runId: score.runId,
        position: score.position,
        status: score.status,
        score: score.score,
      })),
      median: row.median,
      spread: row.spread,
      isStable: row.isStable,
    })),
    total: stability.total,
    page: stability.page,
    limit: stability.limit,
  }
}

/** What each run of a series gave for one row of its stability. */
export function toConversationRunSeriesRecordDto(
  appConfig: AppConfig,
  key: string,
  recordAcrossRuns: ConversationRecordAcrossRuns,
): ConversationRunSeriesRecordOutputDto {
  return {
    key,
    runs: recordAcrossRuns.map((entry) => ({
      runId: entry.runId,
      position: entry.position,
      status: entry.status,
      record: entry.record ? toConversationRunRecordDto(appConfig, entry.record) : null,
    })),
  }
}
