import {
  AgentModel,
  EVALUATION_CONVERSATION_RUN_JUDGE_INSTRUCTIONS_MAX_LENGTH,
} from "@bayes-platform/api-contracts"
import { Inject, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import { In, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { Agent } from "@/domains/agents/agent.entity"
import { toRunDescription } from "../../run-series/run-description"
import { EvaluationConversationDataset } from "../datasets/evaluation-conversation-dataset.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationDatasetRecordRepository } from "../datasets/records/evaluation-conversation-dataset-record.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import {
  EvaluationConversationDatasetSubsetRepository,
  isSubsetForeignKeyViolation,
} from "../datasets/subsets/evaluation-conversation-dataset-subset.repository"
import {
  EvaluationConversationRun,
  type EvaluationConversationRunSummary,
} from "./evaluation-conversation-run.entity"
import { batchArray } from "./evaluation-conversation-run.helpers"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunRepository } from "./evaluation-conversation-run.repository"
import {
  EVALUATION_CONVERSATION_RUN_BATCH_SERVICE,
  type EvaluationConversationRunBatchService,
} from "./evaluation-conversation-run-batch.interface"
import { EvaluationConversationRunRecord } from "./records/evaluation-conversation-run-record.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunRecordRepository } from "./records/evaluation-conversation-run-record.repository"

const BATCH_SIZE = 500

/** The queued jobs of one run: the job that starts it, and those of its records not done yet. */
export type RunPendingJobs = {
  evaluationConversationRunId: string
  runRecordIds: string[]
}

/** What starts a conversation run. */
type ConversationRunFields = {
  evaluationConversationDatasetId: string
  /** A subset of the dataset, for a run that asks its records alone: none asks them all. */
  evaluationConversationDatasetSubsetId?: string | null
  agentId: string
  agentSettingsId: string
  judgeModel: AgentModel
  judgeInstructions: string | null
  /** What the person says about the run: blank is none. */
  description?: string | null
}

@Injectable()
export class EvaluationConversationRunsService {
  private readonly runConnectRepository: ConnectRepository<EvaluationConversationRun>
  private readonly runRecordConnectRepository: ConnectRepository<EvaluationConversationRunRecord>
  private readonly datasetConnectRepository: ConnectRepository<EvaluationConversationDataset>
  private readonly agentConnectRepository: ConnectRepository<Agent>

  constructor(
    @InjectRepository(EvaluationConversationRun)
    evaluationConversationRunRepository: Repository<EvaluationConversationRun>,
    @InjectRepository(EvaluationConversationRunRecord)
    evaluationConversationRunRecordRepository: Repository<EvaluationConversationRunRecord>,
    @InjectRepository(EvaluationConversationDataset)
    evaluationConversationDatasetRepository: Repository<EvaluationConversationDataset>,
    @InjectRepository(Agent)
    agentRepository: Repository<Agent>,
    @Inject(EVALUATION_CONVERSATION_RUN_BATCH_SERVICE)
    private readonly batchService: EvaluationConversationRunBatchService,
    private readonly runRecordRepository: EvaluationConversationRunRecordRepository,
    private readonly runRepository: EvaluationConversationRunRepository,
    private readonly subsetRepository: EvaluationConversationDatasetSubsetRepository,
    private readonly datasetRecordRepository: EvaluationConversationDatasetRecordRepository,
  ) {
    this.runConnectRepository = new ConnectRepository(
      evaluationConversationRunRepository,
      "evaluationConversationRun",
    )
    this.runRecordConnectRepository = new ConnectRepository(
      evaluationConversationRunRecordRepository,
      "evaluationConversationRunRecord",
    )
    this.datasetConnectRepository = new ConnectRepository(
      evaluationConversationDatasetRepository,
      "evaluationConversationDataset",
    )
    this.agentConnectRepository = new ConnectRepository(agentRepository, "agent")
  }

  async createRun({
    connectScope,
    fields,
  }: {
    connectScope: RequiredConnectScope
    fields: ConversationRunFields
  }): Promise<EvaluationConversationRun> {
    const { judgeInstructions, description, subsetId } = await this.validateRunFields({
      connectScope,
      fields,
    })

    try {
      return await this.runConnectRepository.createAndSave(connectScope, {
        evaluationConversationDatasetId: fields.evaluationConversationDatasetId,
        evaluationConversationDatasetSubsetId: subsetId,
        agentId: fields.agentId,
        agentSettingsId: fields.agentSettingsId,
        judgeModel: fields.judgeModel,
        judgeInstructions,
        description,
        status: "pending",
        summary: null,
      })
    } catch (error) {
      // The subset was deleted since it was checked.
      if (subsetId !== null && isSubsetForeignKeyViolation(error)) throw subsetNotFound(subsetId)
      throw error
    }
  }

  /**
   * Checks what starts a run, or a series of runs: the judge, the description, the dataset of the
   * scope, its subset and its conversation agent. Returns the judge instructions, the description
   * and the subset as they are stored.
   */
  async validateRunFields({
    requireNonEmptySubset = true,
    connectScope,
    fields,
  }: {
    connectScope: RequiredConnectScope
    fields: Omit<ConversationRunFields, "agentSettingsId">
    requireNonEmptySubset?: boolean
  }): Promise<{
    judgeInstructions: string | null
    description: string | null
    subsetId: string | null
  }> {
    if (!Object.values(AgentModel).includes(fields.judgeModel)) {
      throw new UnprocessableEntityException(`Invalid judge model: ${fields.judgeModel}`)
    }

    // The request body is not schema-validated, so guard the type at runtime
    // before calling string methods on it.
    if (fields.judgeInstructions != null && typeof fields.judgeInstructions !== "string") {
      throw new UnprocessableEntityException("judgeInstructions must be a string or null")
    }
    if (
      fields.judgeInstructions != null &&
      fields.judgeInstructions.length > EVALUATION_CONVERSATION_RUN_JUDGE_INSTRUCTIONS_MAX_LENGTH
    ) {
      throw new UnprocessableEntityException(
        `judgeInstructions must be at most ${EVALUATION_CONVERSATION_RUN_JUDGE_INSTRUCTIONS_MAX_LENGTH} characters`,
      )
    }
    // Blank instructions are stored as null so the grader can skip them.
    const judgeInstructions = fields.judgeInstructions?.trim() || null
    const description = toRunDescription(fields.description ?? null)

    // Ensure dataset exists and belongs to the same project/organization before creating run to avoid orphaned runs and to validate access upfront
    await this.getDataset({ id: fields.evaluationConversationDatasetId, connectScope })
    // A subset of another dataset, or of another project, is not found either.
    const subsetId = fields.evaluationConversationDatasetSubsetId ?? null
    if (subsetId !== null) {
      const subset = await this.subsetRepository.findOneOfDataset(connectScope, {
        datasetId: fields.evaluationConversationDatasetId,
        subsetId,
      })
      if (!subset) throw subsetNotFound(subsetId)
      // A run of an empty subset would end at once, with no score.
      if (
        requireNonEmptySubset &&
        (await this.datasetRecordRepository.countOfSubset(connectScope, subsetId)) === 0
      ) {
        throw new UnprocessableEntityException(
          `Evaluation dataset subset with id ${subsetId} has no record to evaluate`,
        )
      }
    }

    const agent = await this.agentConnectRepository.getOneById(connectScope, fields.agentId)
    if (!agent) {
      throw new NotFoundException(`Agent with id ${fields.agentId} not found`)
    }

    if (agent.type !== "conversation") {
      throw new UnprocessableEntityException(
        "Only conversation agents can be used for evaluation runs",
      )
    }

    return { judgeInstructions, description, subsetId }
  }

  async getDataset({
    id,
    connectScope,
  }: {
    id: string
    connectScope: RequiredConnectScope
  }): Promise<EvaluationConversationDataset> {
    const dataset = await this.datasetConnectRepository.getOneById(connectScope, id)
    if (!dataset) {
      throw new NotFoundException(`Evaluation dataset with id ${id} not found`)
    }

    return dataset
  }

  async getRun({
    connectScope,
    runId,
  }: {
    connectScope: RequiredConnectScope
    runId: string
  }): Promise<EvaluationConversationRun | null> {
    return this.runConnectRepository.getOneById(connectScope, runId)
  }

  /**
   * Writes what a person says about a run, whatever its status: blank clears it. Returns the run
   * with its new description.
   */
  async setRunDescription({
    connectScope,
    evaluationConversationRun,
    description,
  }: {
    connectScope: RequiredConnectScope
    evaluationConversationRun: EvaluationConversationRun
    description: string | null
  }): Promise<EvaluationConversationRun> {
    const runDescription = toRunDescription(description)
    const isUpdated = await this.runRepository.setDescription(
      connectScope,
      evaluationConversationRun.id,
      runDescription,
    )
    // The run was deleted since it was loaded.
    if (!isUpdated) {
      throw new NotFoundException(
        `Evaluation conversation run with id ${evaluationConversationRun.id} not found`,
      )
    }
    evaluationConversationRun.description = runDescription
    return evaluationConversationRun
  }

  async markRunCancelled({
    evaluationConversationRun,
    connectScope,
  }: {
    connectScope: RequiredConnectScope
    evaluationConversationRun: EvaluationConversationRun
  }): Promise<EvaluationConversationRun> {
    if (
      // Only allow cancelling runs that are currently pending or running. Completed, failed or cancelled runs cannot be cancelled (again)
      ["pending", "running"].indexOf(evaluationConversationRun.status) === -1
    ) {
      throw new UnprocessableEntityException(
        `Evaluation run is in status "${evaluationConversationRun.status}" and cannot be cancelled`,
      )
    }

    // Targeted update instead of saving the guard-time entity: a full save
    // would write back a stale summary snapshot over counts committed by
    // workers under the processor's lock. The status filter keeps the
    // transition atomic if a worker completes the run concurrently.
    await this.runConnectRepository.updateManyBy({
      connectScope,
      where: { id: evaluationConversationRun.id, status: In(["pending", "running"]) },
      fields: { status: "cancelled" },
    })

    await this.runRecordConnectRepository.updateManyBy({
      connectScope,
      where: { evaluationConversationRunId: evaluationConversationRun.id, status: "running" },
      fields: { status: "cancelled" },
    })

    const cancelledRun = await this.runConnectRepository.getOneById(
      connectScope,
      evaluationConversationRun.id,
      // The response DTO exposes the pinned agent-settings snapshot.
      { relations: ["agentSettings"] },
    )
    if (!cancelledRun) {
      throw new NotFoundException(
        `Evaluation conversation run with id ${evaluationConversationRun.id} not found`,
      )
    }
    return cancelledRun
  }

  async listRuns({
    connectScope,
  }: {
    connectScope: RequiredConnectScope
  }): Promise<EvaluationConversationRun[]> {
    const runs = await this.runConnectRepository.find(connectScope, {
      order: { createdAt: "DESC" },
      // Run responses expose the pinned agent-settings snapshot.
      relations: { agentSettings: true },
    })
    return runs
  }

  /** One page of the project's runs, newest first, with their pinned settings, optionally of one agent. */
  async listRunsPaginated({
    connectScope,
    agentId,
    page,
    limit,
  }: {
    connectScope: RequiredConnectScope
    agentId?: string
    page: number
    limit: number
  }): Promise<{ runs: EvaluationConversationRun[]; total: number }> {
    const alias = "evaluationConversationRun"

    const query = this.runConnectRepository
      .newQueryBuilderWithConnectScope(connectScope)
      .leftJoinAndSelect(`${alias}.agentSettings`, "agentSettings")
      .orderBy(`${alias}.createdAt`, "DESC")
      .addOrderBy(`${alias}.id`, "DESC")
      .skip(page * limit)
      .take(limit)
    if (agentId !== undefined) query.andWhere(`${alias}.agentId = :agentId`, { agentId })

    const [runs, total] = await query.getManyAndCount()

    return { runs, total }
  }

  async getRunRecordsPaginated({
    connectScope,
    runId,
    page,
    limit,
  }: {
    connectScope: RequiredConnectScope
    runId: string
    page: number
    limit: number
  }): Promise<{ records: EvaluationConversationRunRecord[]; total: number }> {
    const alias = "evaluationConversationRunRecord"

    const query = this.runRecordConnectRepository
      .newQueryBuilderWithConnectScope(connectScope)
      .andWhere(`${alias}.evaluation_conversation_run_id = :runId`, { runId })
      .orderBy(`${alias}.createdAt`, "ASC")
      // Bulk-inserted records share created_at; the id tiebreaker keeps pages stable.
      .addOrderBy(`${alias}.id`, "ASC")
      .skip(page * limit)
      .take(limit)

    const [records, total] = await query.getManyAndCount()

    return { records, total }
  }

  async enqueueExecuteRun({
    evaluationConversationRun,
    connectScope,
    recordLimit,
    datasetRecordIds,
  }: {
    evaluationConversationRun: EvaluationConversationRun
    connectScope: RequiredConnectScope
    recordLimit?: number | null
    datasetRecordIds?: string[] | null
  }): Promise<void> {
    await this.batchService.enqueueExecuteRun({
      evaluationConversationRunId: evaluationConversationRun.id,
      organizationId: connectScope.organizationId,
      projectId: connectScope.projectId,
      recordLimit: recordLimit ?? null,
      datasetRecordIds: datasetRecordIds ?? null,
    })
  }

  async retryRun({
    evaluationConversationRun,
    connectScope,
  }: {
    evaluationConversationRun: EvaluationConversationRun
    connectScope: RequiredConnectScope
  }): Promise<void> {
    const allRunRecords = await this.runRecordConnectRepository.find(connectScope, {
      where: { evaluationConversationRunId: evaluationConversationRun.id },
    })
    const retryableRecords = allRunRecords.filter(
      (runRecord) => runRecord.status === "error" || runRecord.status === "cancelled",
    )

    // Nothing to retry: keep the run untouched instead of flipping it to a
    // "running" state that no worker would ever complete.
    if (retryableRecords.length === 0) return

    // Snapshot the pre-retry run state so a failed enqueue can restore it.
    const previousStatus = evaluationConversationRun.status
    const previousSummary = evaluationConversationRun.summary

    // Reset the retried records so the processor's status === "running" guard
    // lets them through, clearing the stale results of the previous attempt.
    await this.runRecordRepository.resetForRetry(
      connectScope,
      retryableRecords.map((runRecord) => runRecord.id),
    )

    // Recompute the summary from the post-reset record statuses: retried records
    // are running again and no error/cancelled records remain.
    const gradedRecords = allRunRecords.filter((runRecord) => runRecord.status === "graded")
    const runningCount =
      allRunRecords.filter((runRecord) => runRecord.status === "running").length +
      retryableRecords.length
    // Scores are integers 0-5; keep one decimal on the average so it matches
    // the processor's recomputation instead of flickering to an integer.
    const averageScore =
      gradedRecords.length > 0
        ? Math.round(
            (gradedRecords.reduce((sum, runRecord) => sum + (runRecord.score ?? 0), 0) /
              gradedRecords.length) *
              10,
          ) / 10
        : null
    const summary: EvaluationConversationRunSummary = {
      total: allRunRecords.length,
      graded: gradedRecords.length,
      errors: 0,
      running: runningCount,
      averageScore,
    }

    await this.runConnectRepository.updateManyBy({
      connectScope,
      where: { id: evaluationConversationRun.id },
      fields: { status: "running", summary },
    })

    const batches = batchArray(retryableRecords, BATCH_SIZE)

    try {
      await Promise.all(
        batches.map(
          async (batch) =>
            await this.batchService.retryRunRecords(
              batch.map((runRecord) => ({
                connectScope,
                evaluationConversationRun,
                runRecordId: runRecord.id,
              })),
            ),
        ),
      )
    } catch (error) {
      // Compensate: restore the retried records from their in-memory pre-retry
      // state — a record left "running" with no queue job would be permanently
      // stuck (not retryable, not cancellable) — then put the run back too.
      // Records whose jobs did enqueue are skipped by the processor's
      // status === "running" guard once restored.
      await Promise.all(
        retryableRecords.map((runRecord) => this.runRecordConnectRepository.saveOne(runRecord)),
      )
      await this.runConnectRepository.updateManyBy({
        connectScope,
        where: { id: evaluationConversationRun.id },
        fields: { status: previousStatus, summary: previousSummary },
      })

      throw new UnprocessableEntityException(
        `Failed to retry jobs for the evaluation run ${evaluationConversationRun.id}. Error: ${error instanceof Error ? error.message : "No error message"}`,
      )
    }
  }

  async removePendingJobsForRun({
    evaluationConversationRunId,
    connectScope,
  }: {
    evaluationConversationRunId: string
    connectScope: RequiredConnectScope
  }): Promise<void> {
    await this.removePendingJobs(
      await this.findPendingJobs({ connectScope, evaluationConversationRunId }),
    )
  }

  /**
   * The queued jobs of the runs that asked a subset, read before the subset and its runs are
   * deleted: their run records go with them, and the jobs are found through these.
   */
  async findPendingJobsOfSubsetRuns({
    connectScope,
    subsetId,
  }: {
    connectScope: RequiredConnectScope
    subsetId: string
  }): Promise<RunPendingJobs[]> {
    const runIds = await this.runRepository.findIdsOfSubset(connectScope, subsetId)
    const pendingJobs: RunPendingJobs[] = []
    for (const evaluationConversationRunId of runIds) {
      pendingJobs.push(await this.findPendingJobs({ connectScope, evaluationConversationRunId }))
    }
    return pendingJobs
  }

  /**
   * Removes the queued jobs of runs that were deleted, once their deletion is committed: a
   * deletion rolled back keeps the runs with their jobs. Best-effort, as for one run.
   */
  async removePendingJobsOfDeletedRuns(pendingJobsOfRuns: RunPendingJobs[]): Promise<void> {
    for (const pendingJobs of pendingJobsOfRuns) {
      try {
        await this.removePendingJobs(pendingJobs)
      } catch {
        // Best-effort: the runs are gone, and a worker finds nothing to run for a stale job
      }
    }
  }

  /** The job that starts a run, and those of its records not done yet. */
  private async findPendingJobs({
    connectScope,
    evaluationConversationRunId,
  }: {
    connectScope: RequiredConnectScope
    evaluationConversationRunId: string
  }): Promise<RunPendingJobs> {
    const unfinishedRecords = await this.runRecordConnectRepository.find(connectScope, {
      where: { evaluationConversationRunId, status: "running" },
    })
    return {
      evaluationConversationRunId,
      runRecordIds: unfinishedRecords.map((runRecord) => runRecord.id),
    }
  }

  private async removePendingJobs({
    evaluationConversationRunId,
    runRecordIds,
  }: RunPendingJobs): Promise<void> {
    const batches = batchArray(runRecordIds, BATCH_SIZE)

    try {
      // Remove the pending execute-run job first: a run cancelled or deleted
      // before the starter picks it up must not fan out records afterwards.
      await this.batchService.removePendingExecuteRun(evaluationConversationRunId)
      await Promise.all(
        batches.map(async (batch) => await this.batchService.removePendingRunRecords(batch)),
      )
    } catch (error) {
      throw new UnprocessableEntityException(
        `Failed to remove pending jobs for the run ${evaluationConversationRunId}. Error: ${error instanceof Error ? error.message : "No error message"}`,
      )
    }
  }

  async deleteRun({
    connectScope,
    evaluationConversationRunId,
  }: {
    connectScope: RequiredConnectScope
    evaluationConversationRunId: string
  }): Promise<void> {
    try {
      await this.removePendingJobsForRun({ connectScope, evaluationConversationRunId })
    } catch {
      // Best-effort: proceed with delete even if job cleanup fails
    }

    await this.runRecordConnectRepository.deleteManyBy({
      connectScope,
      where: { evaluationConversationRunId },
      softDelete: false,
    })

    const isDeleted = await this.runConnectRepository.deleteOneById({
      connectScope,
      id: evaluationConversationRunId,
      softDelete: false,
    })

    if (!isDeleted) {
      throw new NotFoundException(
        `Evaluation conversation run with id ${evaluationConversationRunId} not found`,
      )
    }
  }
}

function subsetNotFound(subsetId: string): NotFoundException {
  return new NotFoundException(`Evaluation dataset subset with id ${subsetId} not found`)
}
