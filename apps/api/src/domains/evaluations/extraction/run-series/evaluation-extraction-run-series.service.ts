import { Injectable, Logger, NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import { validate as isUuid } from "uuid"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { toRunDescription } from "../../run-series/run-description"
import { type Figures, figuresOf } from "../../run-series/run-series-stability"
import type { EvaluationExtractionDatasetRecordData } from "../datasets/records/evaluation-extraction-dataset-record.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationExtractionDatasetRecordRepository } from "../datasets/records/evaluation-extraction-dataset-record.repository"
import type {
  EvaluationExtractionRun,
  EvaluationExtractionRunKeyMapping,
  EvaluationExtractionRunStatus,
} from "../runs/evaluation-extraction-run.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationExtractionRunRepository } from "../runs/evaluation-extraction-run.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationExtractionRunStatusNotifierService } from "../runs/evaluation-extraction-run-status-notifier.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationExtractionRunsService } from "../runs/evaluation-extraction-runs.service"
import type { EvaluationExtractionRunRecord } from "../runs/records/evaluation-extraction-run-record.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationExtractionRunRecordRepository } from "../runs/records/evaluation-extraction-run-record.repository"
import type { EvaluationExtractionRunSeries } from "./evaluation-extraction-run-series.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import {
  EvaluationExtractionRunSeriesRepository,
  type ListedEvaluationExtractionRunSeries,
} from "./evaluation-extraction-run-series.repository"
import {
  type ExtractionStability,
  type ExtractionStabilityRow,
  extractionStabilityOf,
} from "./extraction-run-series-stability"

/** What starts a series of extraction runs. */
export type ExtractionRunSeriesFields = {
  evaluationExtractionDatasetId: string
  agentId: string
  agentSettingsId: string
  keyMapping: EvaluationExtractionRunKeyMapping
  /** What the person says about the series: blank is none. */
  description: string | null
  repetitions: number
  /** The first records of the dataset the runs use: none for all of them. */
  recordLimit: number | null
}

/** A row of the comparison, with the data of its dataset record that names it on screen. */
export type ExtractionRunSeriesStabilityRow = ExtractionStabilityRow & {
  /** Empty when the dataset record is gone. */
  datasetRecordData: EvaluationExtractionDatasetRecordData
}

/** The stability of a series, with one page of its rows. */
export type ExtractionRunSeriesStability = Omit<ExtractionStability, "rows"> & {
  completedRuns: number
  totalRuns: number
  /** Over the perfect-match rate of each completed run that has records. */
  figures: Figures
  rows: ExtractionRunSeriesStabilityRow[]
  /** How many rows there are in all, `rows` being one page of them. */
  total: number
  page: number
  limit: number
}

/** What each run of a series gave for one record of the comparison. */
export type ExtractionRecordAcrossRuns = {
  runId: string
  position: number
  status: EvaluationExtractionRunStatus
  record: EvaluationExtractionRunRecord | null
}

const UNFINISHED_STATUSES: EvaluationExtractionRunStatus[] = ["pending", "running"]

/** The same extraction run started several times, to measure how stable the agent is. */
@Injectable()
export class EvaluationExtractionRunSeriesService {
  private readonly logger = new Logger(EvaluationExtractionRunSeriesService.name)

  constructor(
    private readonly transactionService: TransactionService,
    private readonly seriesRepository: EvaluationExtractionRunSeriesRepository,
    private readonly runRepository: EvaluationExtractionRunRepository,
    private readonly runRecordRepository: EvaluationExtractionRunRecordRepository,
    private readonly datasetRecordRepository: EvaluationExtractionDatasetRecordRepository,
    private readonly runsService: EvaluationExtractionRunsService,
    private readonly statusNotifierService: EvaluationExtractionRunStatusNotifierService,
  ) {}

  /**
   * Creates a series and its pending runs on the first records of the dataset, fixed now, and
   * starts them. When a run cannot be started, the series is deleted and the error thrown.
   */
  async createSeries({
    connectScope,
    userId,
    fields,
  }: {
    connectScope: RequiredConnectScope
    userId: string
    fields: ExtractionRunSeriesFields
  }): Promise<EvaluationExtractionRunSeries> {
    if (fields.repetitions < 2)
      throw new UnprocessableEntityException("A series requires multiple runs")
    const prepared = await this.prepareRuns({ connectScope, userId, fields })
    if (!prepared) throw new UnprocessableEntityException("The dataset has no records")
    const { series, runs, datasetRecordIds } = prepared
    if (!series) throw new UnprocessableEntityException("A series requires multiple runs")
    try {
      for (const run of runs) {
        await this.runsService.enqueueExecuteRun({
          evaluationExtractionRun: run,
          connectScope,
          datasetRecordIds,
        })
      }
    } catch (error) {
      await this.deleteSeriesAfterFailedCreate(connectScope, series.id)
      throw error
    }

    return this.getSeriesOrThrow(connectScope, series.id)
  }

  /** Freeze the input rows and create pending runs without contacting Redis.
   * The scheduler wraps this and its delivery state in one transaction. */
  async prepareRuns({
    connectScope,
    userId,
    fields,
  }: {
    connectScope: RequiredConnectScope
    userId: string
    fields: ExtractionRunSeriesFields
  }) {
    await this.runsService.validateRunFields({ connectScope, fields })
    const description = toRunDescription(fields.description)
    const datasetRecordIds = await this.datasetRecordRepository.listRecordIdsInOrder(
      connectScope,
      fields.evaluationExtractionDatasetId,
      fields.recordLimit,
    )
    if (datasetRecordIds.length === 0) {
      return null
    }

    const runFields = {
      evaluationExtractionDatasetId: fields.evaluationExtractionDatasetId,
      agentId: fields.agentId,
      agentSettingsId: fields.agentSettingsId,
      keyMapping: fields.keyMapping,
    }
    if (fields.repetitions === 1) {
      const run = await this.runRepository.createPending(connectScope, runFields)
      return { series: null, runs: [run], datasetRecordIds }
    }
    const { series, runs } = await this.transactionService.run(async () => {
      const createdSeries = await this.seriesRepository.createSeries(connectScope, {
        ...runFields,
        repetitions: fields.repetitions,
        recordLimit: fields.recordLimit,
        description,
        createdById: userId,
        datasetRecordIds,
      })
      const createdRuns = await this.runRepository.createRunsOfSeries(
        connectScope,
        runFields,
        createdSeries.id,
        fields.repetitions,
      )
      return { series: createdSeries, runs: createdRuns }
    })

    return { series, runs, datasetRecordIds }
  }

  /** A series of the scope with its settings and its runs in position order, or null. */
  getSeries(
    connectScope: RequiredConnectScope,
    seriesId: string,
  ): Promise<EvaluationExtractionRunSeries | null> {
    return this.seriesRepository.findOneWithRuns(connectScope, seriesId)
  }

  /** The series of the scope, the newest first, each with its runs in position order. */
  listSeries(connectScope: RequiredConnectScope): Promise<ListedEvaluationExtractionRunSeries[]> {
    return this.seriesRepository.listWithRuns(connectScope)
  }

  /**
   * Compares the records of the completed runs of a series, and gives the figures over their
   * perfect-match rates with one page of the rows.
   */
  async getStability({
    connectScope,
    series,
    page,
    limit,
  }: {
    connectScope: RequiredConnectScope
    series: EvaluationExtractionRunSeries
    page: number
    limit: number
  }): Promise<ExtractionRunSeriesStability> {
    const completedRuns = series.runs.filter((run) => run.status === "completed")
    const records = await this.runRecordRepository.listOfRuns(
      connectScope,
      completedRuns.map((run) => run.id),
    )
    const stability = extractionStabilityOf({
      datasetRecordIds: series.datasetRecordIds,
      scoredKeys: series.keyMapping
        .filter((entry) => entry.mode === "scored")
        .map((entry) => entry.agentOutputKey),
      runs: completedRuns.map((run) => ({
        runId: run.id,
        position: run.seriesPosition ?? 0,
        records: records.filter((record) => record.evaluationExtractionRunId === run.id),
      })),
    })
    const pageRows = stability.rows.slice(page * limit, (page + 1) * limit)
    // Only the rows of the page name their record on screen.
    const dataById = await this.datasetRecordRepository.findDataByIds(
      connectScope,
      pageRows.map((row) => row.evaluationExtractionDatasetRecordId),
    )
    const perfectMatchRates = completedRuns.flatMap((run) =>
      run.summary && run.summary.total > 0 ? [run.summary.perfectMatches / run.summary.total] : [],
    )
    return {
      completedRuns: completedRuns.length,
      totalRuns: series.runs.length,
      figures: figuresOf(perfectMatchRates),
      stableRecords: stability.stableRecords,
      totalRecords: stability.totalRecords,
      rows: pageRows.map((row) => ({
        ...row,
        datasetRecordData: dataById.get(row.evaluationExtractionDatasetRecordId) ?? {},
      })),
      total: stability.rows.length,
      page,
      limit,
    }
  }

  /**
   * What every run of a series gave for one row of the comparison, in position order: none for a
   * run that has no record for it.
   */
  async getRecordAcrossRuns({
    connectScope,
    series,
    key,
  }: {
    connectScope: RequiredConnectScope
    series: EvaluationExtractionRunSeries
    key: string
  }): Promise<ExtractionRecordAcrossRuns[]> {
    const runs = [...series.runs].sort(
      (first, second) => (first.seriesPosition ?? 0) - (second.seriesPosition ?? 0),
    )
    // The key of a row is the id of its dataset record: anything else is of no record.
    const records = isUuid(key)
      ? await this.runRecordRepository.listOfRunsForDatasetRecord(
          connectScope,
          runs.map((run) => run.id),
          key,
        )
      : []
    return runs.map((run) => ({
      runId: run.id,
      position: run.seriesPosition ?? 0,
      status: run.status,
      record: records.find((record) => record.evaluationExtractionRunId === run.id) ?? null,
    }))
  }

  /**
   * Cancels the runs of a series that are still pending or running, and announces their new
   * status. Returns the series as it is then.
   */
  async cancelSeries({
    connectScope,
    series,
  }: {
    connectScope: RequiredConnectScope
    series: EvaluationExtractionRunSeries
  }): Promise<EvaluationExtractionRunSeries> {
    const unfinishedRuns = series.runs.filter((run) => UNFINISHED_STATUSES.includes(run.status))
    // Each run is cancelled on its own: one that fails does not keep the others running.
    let firstError: unknown = null
    for (const run of unfinishedRuns) {
      try {
        await this.cancelRun(connectScope, run)
      } catch (error) {
        this.logger.error(
          `Failed to cancel run ${run.id} of series ${series.id}: ${error instanceof Error ? error.message : String(error)}`,
        )
        firstError ??= error
      }
    }
    if (firstError !== null) throw firstError
    return this.getSeriesOrThrow(connectScope, series.id)
  }

  /** Deletes a series: each of its runs with their records and jobs, then the series. */
  async deleteSeries({
    connectScope,
    seriesId,
  }: {
    connectScope: RequiredConnectScope
    seriesId: string
  }): Promise<void> {
    const series = await this.getSeriesOrThrow(connectScope, seriesId)
    for (const run of series.runs) {
      await this.runsService.deleteRun({ connectScope, evaluationExtractionRunId: run.id })
    }
    const isDeleted = await this.seriesRepository.deleteOne(connectScope, seriesId)
    if (!isDeleted) throw seriesNotFound(seriesId)
  }

  /** Removes the pending jobs of a run, at best, then cancels it and announces its new status. */
  private async cancelRun(
    connectScope: RequiredConnectScope,
    run: EvaluationExtractionRun,
  ): Promise<void> {
    try {
      await this.runsService.removePendingJobsForRun({
        evaluationExtractionRunId: run.id,
        connectScope,
      })
    } catch (error) {
      // Best effort, as for one run: the processor skips the records of a cancelled run.
      this.logger.warn(
        `Failed to remove pending jobs for run ${run.id}; continuing with cancel: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
    const cancelledRun = await this.runsService.markRunCancelled({
      evaluationExtractionRun: run,
      connectScope,
    })
    await this.statusNotifierService.notifyRunStatusChanged({
      evaluationExtractionRunId: cancelledRun.id,
      organizationId: cancelledRun.organizationId,
      projectId: cancelledRun.projectId,
      status: cancelledRun.status,
      summary: cancelledRun.summary,
      updatedAt: cancelledRun.updatedAt.getTime(),
    })
  }

  /** Deletes what a failed create left. A failure is logged: the create's own error is thrown. */
  private async deleteSeriesAfterFailedCreate(
    connectScope: RequiredConnectScope,
    seriesId: string,
  ): Promise<void> {
    try {
      await this.deleteSeries({ connectScope, seriesId })
    } catch (cleanupError) {
      this.logger.error(
        `Failed to delete series ${seriesId} after its create failed: ${cleanupError instanceof Error ? cleanupError.message : String(cleanupError)}`,
        cleanupError instanceof Error ? cleanupError.stack : undefined,
      )
    }
  }

  private async getSeriesOrThrow(
    connectScope: RequiredConnectScope,
    seriesId: string,
  ): Promise<EvaluationExtractionRunSeries> {
    const series = await this.seriesRepository.findOneWithRuns(connectScope, seriesId)
    if (!series) throw seriesNotFound(seriesId)
    return series
  }
}

function seriesNotFound(seriesId: string): NotFoundException {
  return new NotFoundException(`Evaluation extraction run series with id ${seriesId} not found`)
}
