import type {
  ExtractionRunSeriesOutputDto,
  ExtractionRunSeriesRecordOutputDto,
  ExtractionRunSeriesStabilityOutputDto,
} from "@bayes-platform/eval-contracts"
import { InternalServerErrorException } from "@nestjs/common"
import type { EndpointRequestWithEvaluationExtractionRunSeries } from "@/common/context/request.interface"
import type { EvaluationExtractionRunSeriesService } from "@/domains/evaluations/extraction/run-series/evaluation-extraction-run-series.service"
import { runSeriesStatusOf } from "@/domains/evaluations/run-series/run-series-stability"
import { toExtractionRunRecordDto } from "../runs/run.mappers"

type ExtractionRunSeries =
  EndpointRequestWithEvaluationExtractionRunSeries["evaluationExtractionRunSeries"]

type ExtractionRunSeriesStability = Awaited<
  ReturnType<EvaluationExtractionRunSeriesService["getStability"]>
>

type ExtractionRecordAcrossRuns = Awaited<
  ReturnType<EvaluationExtractionRunSeriesService["getRecordAcrossRuns"]>
>

/** The place of a run in its series: every run of a series has one. */
function positionOf(run: ExtractionRunSeries["runs"][number]): number {
  if (run.seriesPosition === null) {
    throw new InternalServerErrorException(`Run ${run.id} of a series has no position`)
  }
  return run.seriesPosition
}

/**
 * A series, with the fields Evaluation reads: its status comes from its runs, which come in
 * position order, as the context resolver and `listSeries` load them.
 */
export function toExtractionRunSeriesDto(
  series: Omit<ExtractionRunSeries, "datasetRecordIds">,
): ExtractionRunSeriesOutputDto {
  return {
    id: series.id,
    evaluationExtractionDatasetId: series.evaluationExtractionDatasetId,
    agentId: series.agentId,
    agentSettings: {
      instructions: series.agentSettings.instructions,
      model: series.agentSettings.model,
      revision: series.agentSettings.revision,
      providerOptions: series.agentSettings.providerOptions,
      documentsRagMode: series.agentSettings.documentsRagMode,
    },
    keyMapping: series.keyMapping,
    repetitions: series.repetitions,
    recordLimit: series.recordLimit,
    description: series.description,
    status: runSeriesStatusOf(series.runs.map((run) => run.status)),
    runs: series.runs.map((run) => ({
      id: run.id,
      position: positionOf(run),
      status: run.status,
      summary: run.summary,
    })),
    createdAt: series.createdAt.getTime(),
    updatedAt: series.updatedAt.getTime(),
  }
}

/** The stability of a series, with one page of its rows. */
export function toExtractionRunSeriesStabilityDto(
  stability: ExtractionRunSeriesStability,
): ExtractionRunSeriesStabilityOutputDto {
  return {
    completedRuns: stability.completedRuns,
    totalRuns: stability.totalRuns,
    figures: stability.figures,
    stableRecords: stability.stableRecords,
    totalRecords: stability.totalRecords,
    rows: stability.rows.map((row) => ({
      key: row.key,
      evaluationExtractionDatasetRecordId: row.evaluationExtractionDatasetRecordId,
      datasetRecordData: row.datasetRecordData,
      results: row.results.map((result) => ({
        runId: result.runId,
        position: result.position,
        status: result.status,
      })),
      perfectMatches: row.perfectMatches,
      varyingFields: row.varyingFields,
      errors: row.errors,
      isStable: row.isStable,
    })),
    total: stability.total,
    page: stability.page,
    limit: stability.limit,
  }
}

/** What each run of a series gave for one row of its stability. */
export function toExtractionRunSeriesRecordDto(
  key: string,
  recordAcrossRuns: ExtractionRecordAcrossRuns,
): ExtractionRunSeriesRecordOutputDto {
  return {
    key,
    runs: recordAcrossRuns.map((entry) => ({
      runId: entry.runId,
      position: entry.position,
      status: entry.status,
      record: entry.record ? toExtractionRunRecordDto(entry.record) : null,
    })),
  }
}
