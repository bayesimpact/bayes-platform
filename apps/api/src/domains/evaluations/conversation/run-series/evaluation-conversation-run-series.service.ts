import type { AgentModel } from "@bayes-platform/api-contracts"
import { Injectable, Logger, NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import { validate as isUuid } from "uuid"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { type Figures, figuresOf } from "../../run-series/run-series-stability"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationDatasetRecordRepository } from "../datasets/records/evaluation-conversation-dataset-record.repository"
import { isSubsetForeignKeyViolation } from "../datasets/subsets/evaluation-conversation-dataset-subset.repository"
import type { EvaluationJudgeInstruction } from "../judge-instructions/evaluation-judge-instruction.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationJudgeInstructionsService } from "../judge-instructions/evaluation-judge-instructions.service"
import type {
  EvaluationConversationRun,
  EvaluationConversationRunStatus,
} from "../runs/evaluation-conversation-run.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunRepository } from "../runs/evaluation-conversation-run.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunStatusNotifierService } from "../runs/evaluation-conversation-run-status-notifier.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunsService } from "../runs/evaluation-conversation-runs.service"
import type { EvaluationConversationRunRecord } from "../runs/records/evaluation-conversation-run-record.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunRecordRepository } from "../runs/records/evaluation-conversation-run-record.repository"
import {
  type ConversationStability,
  conversationRecordKeysOf,
  conversationStabilityOf,
} from "./conversation-run-series-stability"
import type { EvaluationConversationRunSeries } from "./evaluation-conversation-run-series.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import {
  EvaluationConversationRunSeriesRepository,
  type ListedEvaluationConversationRunSeries,
} from "./evaluation-conversation-run-series.repository"

/** What starts a series of conversation runs. */
export type ConversationRunSeriesFields = {
  evaluationConversationDatasetId: string
  /** A subset of the dataset, for runs that ask its records alone: none asks them all. */
  evaluationConversationDatasetSubsetId?: string | null
  agentId: string
  agentSettingsId: string
  judgeModel: AgentModel
  judgeInstructions: string | null
  /** The saved instructions the person started from: none when they wrote their own. */
  startedFrom: EvaluationJudgeInstruction | null
  /** What the person says about the series: blank is none. */
  description: string | null
  repetitions: number
  /** The first records of the dataset, or of its subset, the runs use: none for all of them. */
  recordLimit: number | null
}

/** The stability of a series, with one page of its rows. */
export type ConversationRunSeriesStability = ConversationStability & {
  completedRuns: number
  totalRuns: number
  /** Over the average score of each completed run. */
  figures: Figures
  /** How many rows there are in all, `rows` being one page of them. */
  total: number
  page: number
  limit: number
}

/** What each run of a series gave for one record of the comparison. */
export type ConversationRecordAcrossRuns = {
  runId: string
  position: number
  status: EvaluationConversationRunStatus
  record: EvaluationConversationRunRecord | null
}

const UNFINISHED_STATUSES: EvaluationConversationRunStatus[] = ["pending", "running"]

/** The same conversation run started several times, to measure how stable the agent is. */
@Injectable()
export class EvaluationConversationRunSeriesService {
  private readonly logger = new Logger(EvaluationConversationRunSeriesService.name)

  constructor(
    private readonly transactionService: TransactionService,
    private readonly seriesRepository: EvaluationConversationRunSeriesRepository,
    private readonly runRepository: EvaluationConversationRunRepository,
    private readonly runRecordRepository: EvaluationConversationRunRecordRepository,
    private readonly datasetRecordRepository: EvaluationConversationDatasetRecordRepository,
    private readonly runsService: EvaluationConversationRunsService,
    private readonly judgeInstructionsService: EvaluationJudgeInstructionsService,
    private readonly statusNotifierService: EvaluationConversationRunStatusNotifierService,
  ) {}

  /**
   * Creates a series and its pending runs on the first records of the dataset, or of its subset,
   * fixed now, and starts them. When a run cannot be started, the series is deleted and the error
   * thrown.
   */
  async createSeries({
    connectScope,
    userId,
    fields,
  }: {
    connectScope: RequiredConnectScope
    userId: string
    fields: ConversationRunSeriesFields
  }): Promise<EvaluationConversationRunSeries> {
    if (fields.repetitions < 2)
      throw new UnprocessableEntityException("A series requires multiple runs")
    const prepared = await this.prepareRuns({ connectScope, userId, fields })
    if (!prepared) throw new UnprocessableEntityException("The dataset has no records")
    const { series, runs, datasetRecordIds } = prepared
    if (!series) throw new UnprocessableEntityException("A series requires multiple runs")
    try {
      for (const run of runs) {
        await this.runsService.enqueueExecuteRun({
          evaluationConversationRun: run,
          connectScope,
          datasetRecordIds,
        })
      }
    } catch (error) {
      // Instructions that linking saved anew stay: saved instructions are an asset of the project.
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
    fields: ConversationRunSeriesFields
  }) {
    const { judgeInstructions, description, subsetId } = await this.runsService.validateRunFields({
      // The exact selection below already checks emptiness, including for subsets.
      requireNonEmptySubset: false,
      connectScope,
      fields,
    })
    // The records a single run of the subset, or of the dataset, with the same limit asks.
    const datasetRecordIds = await this.datasetRecordRepository.listRecordIdsInOrder(connectScope, {
      datasetId: fields.evaluationConversationDatasetId,
      subsetId,
      limit: fields.recordLimit,
    })
    if (datasetRecordIds.length === 0) {
      return null
    }

    const runFields = {
      evaluationConversationDatasetId: fields.evaluationConversationDatasetId,
      evaluationConversationDatasetSubsetId: subsetId,
      agentId: fields.agentId,
      agentSettingsId: fields.agentSettingsId,
      judgeModel: fields.judgeModel,
      judgeInstructions,
      judgeInstructionId: null,
    }
    if (fields.repetitions === 1) {
      const run = await this.runRepository.createPending(connectScope, {
        ...runFields,
        description,
      })
      const judgeInstructionId = await this.judgeInstructionsService.linkNewRun({
        connectScope,
        runId: run.id,
        startedFrom: fields.startedFrom,
        content: judgeInstructions,
        userId,
      })
      return { series: null, runs: [run], datasetRecordIds, judgeInstructionId }
    }
    const { series, runs } = await this.transactionService
      .run(async () => {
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
      .catch((error: unknown) => {
        // The subset was deleted since it was checked: answer as a single run does.
        if (subsetId !== null && isSubsetForeignKeyViolation(error)) {
          throw new NotFoundException(`Evaluation dataset subset with id ${subsetId} not found`)
        }
        throw error
      })

    try {
      const judgeInstructionId = await this.linkJudgeInstructions({
        connectScope,
        userId,
        series,
        runs,
        startedFrom: fields.startedFrom,
        judgeInstructions,
      })
      return { series, runs, datasetRecordIds, judgeInstructionId }
    } catch (error) {
      await this.deleteSeriesAfterFailedCreate(connectScope, series.id)
      throw error
    }
  }

  /** A series of the scope with its settings and its runs in position order, or null. */
  getSeries(
    connectScope: RequiredConnectScope,
    seriesId: string,
  ): Promise<EvaluationConversationRunSeries | null> {
    return this.seriesRepository.findOneWithRuns(connectScope, seriesId)
  }

  /** The series of the scope, the newest first, each with its runs in position order. */
  listSeries(connectScope: RequiredConnectScope): Promise<ListedEvaluationConversationRunSeries[]> {
    return this.seriesRepository.listWithRuns(connectScope)
  }

  /**
   * Compares the records of the completed runs of a series, and gives the figures over their
   * average scores with one page of the rows.
   */
  async getStability({
    connectScope,
    series,
    page,
    limit,
  }: {
    connectScope: RequiredConnectScope
    series: EvaluationConversationRunSeries
    page: number
    limit: number
  }): Promise<ConversationRunSeriesStability> {
    const completedRuns = series.runs.filter((run) => run.status === "completed")
    const records = await this.runRecordRepository.listOfRuns(
      connectScope,
      completedRuns.map((run) => run.id),
    )
    const stability = conversationStabilityOf({
      datasetRecordIds: series.datasetRecordIds,
      runs: completedRuns.map((run) => ({
        runId: run.id,
        position: run.seriesPosition ?? 0,
        records: records.filter((record) => record.evaluationConversationRunId === run.id),
      })),
    })
    const averageScores = completedRuns.flatMap((run) =>
      run.summary?.averageScore != null ? [run.summary.averageScore] : [],
    )
    return {
      completedRuns: completedRuns.length,
      totalRuns: series.runs.length,
      figures: figuresOf(averageScores),
      stableRecords: stability.stableRecords,
      totalRecords: stability.totalRecords,
      rows: stability.rows.slice(page * limit, (page + 1) * limit),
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
    series: EvaluationConversationRunSeries
    key: string
  }): Promise<ConversationRecordAcrossRuns[]> {
    const runs = [...series.runs].sort(
      (first, second) => (first.seriesPosition ?? 0) - (second.seriesPosition ?? 0),
    )
    const recordsOfKey = await this.listRecordsOfKey(
      connectScope,
      runs.map((run) => run.id),
      key,
    )
    return runs.map((run) => {
      const runRecords = recordsOfKey.filter(
        (record) => record.evaluationConversationRunId === run.id,
      )
      const keys = conversationRecordKeysOf(runRecords)
      const index = keys.indexOf(key)
      return {
        runId: run.id,
        position: run.seriesPosition ?? 0,
        status: run.status,
        record: index === -1 ? null : (runRecords[index] ?? null),
      }
    })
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
    series: EvaluationConversationRunSeries
  }): Promise<EvaluationConversationRunSeries> {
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
      await this.runsService.deleteRun({ connectScope, evaluationConversationRunId: run.id })
    }
    const isDeleted = await this.seriesRepository.deleteOne(connectScope, seriesId)
    if (!isDeleted) throw seriesNotFound(seriesId)
  }

  /**
   * Links the saved instructions the judge gets once, on the first run, and points the series and
   * the other runs at the same instructions.
   */
  private async linkJudgeInstructions({
    connectScope,
    userId,
    series,
    runs,
    startedFrom,
    judgeInstructions,
  }: {
    connectScope: RequiredConnectScope
    userId: string
    series: EvaluationConversationRunSeries
    runs: EvaluationConversationRun[]
    startedFrom: EvaluationJudgeInstruction | null
    judgeInstructions: string | null
  }): Promise<string | null> {
    const [firstRun, ...otherRuns] = runs
    if (!firstRun) return null
    const judgeInstructionId = await this.judgeInstructionsService.linkNewRun({
      connectScope,
      runId: firstRun.id,
      startedFrom,
      // As the runs store them: blank instructions are none.
      content: judgeInstructions,
      userId,
    })
    if (judgeInstructionId === null) return null
    await this.seriesRepository.setJudgeInstruction(connectScope, series.id, judgeInstructionId)
    for (const run of otherRuns) {
      await this.runRepository.setJudgeInstruction(connectScope, run.id, judgeInstructionId)
    }
    return judgeInstructionId
  }

  /**
   * The records of the runs that may hold one row of the comparison: those of its dataset record,
   * or, for a dataset record deleted since, all those whose dataset record was deleted.
   */
  private listRecordsOfKey(
    connectScope: RequiredConnectScope,
    runIds: string[],
    key: string,
  ): Promise<EvaluationConversationRunRecord[]> {
    if (key.startsWith("deleted:")) {
      return this.runRecordRepository.listOfRunsForDatasetRecord(connectScope, runIds, null)
    }
    // Not an id: no record holds it.
    if (!isUuid(key)) return Promise.resolve([])
    return this.runRecordRepository.listOfRunsForDatasetRecord(connectScope, runIds, key)
  }

  /** Removes the pending jobs of a run, at best, then cancels it and announces its new status. */
  private async cancelRun(
    connectScope: RequiredConnectScope,
    run: EvaluationConversationRun,
  ): Promise<void> {
    try {
      await this.runsService.removePendingJobsForRun({
        evaluationConversationRunId: run.id,
        connectScope,
      })
    } catch (error) {
      // Best effort, as for one run: the processor skips the records of a cancelled run.
      this.logger.warn(
        `Failed to remove pending jobs for run ${run.id}; continuing with cancel: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
    const cancelledRun = await this.runsService.markRunCancelled({
      evaluationConversationRun: run,
      connectScope,
    })
    await this.statusNotifierService.notifyRunStatusChanged({
      evaluationConversationRunId: cancelledRun.id,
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
  ): Promise<EvaluationConversationRunSeries> {
    const series = await this.seriesRepository.findOneWithRuns(connectScope, seriesId)
    if (!series) throw seriesNotFound(seriesId)
    return series
  }
}

function seriesNotFound(seriesId: string): NotFoundException {
  return new NotFoundException(`Evaluation conversation run series with id ${seriesId} not found`)
}
