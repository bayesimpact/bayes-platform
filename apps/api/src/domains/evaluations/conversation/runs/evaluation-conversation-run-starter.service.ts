import { InjectQueue } from "@nestjs/bullmq"
import { Injectable, Logger, NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import type { Queue } from "bullmq"
import { In, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { Agent } from "@/domains/agents/agent.entity"
import { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import { EvaluationConversationDataset } from "../datasets/evaluation-conversation-dataset.entity"
import type { EvaluationConversationDatasetRecord } from "../datasets/records/evaluation-conversation-dataset-record.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationDatasetRecordRepository } from "../datasets/records/evaluation-conversation-dataset-record.repository"
import {
  EVALUATION_CONVERSATION_RUN_QUEUE_NAME,
  EVALUATION_CONVERSATION_RUN_RECORD_JOB_NAME,
} from "./evaluation-conversation-run.constants"
import {
  EvaluationConversationRun,
  type EvaluationConversationRunStatus,
} from "./evaluation-conversation-run.entity"
import { batchArray } from "./evaluation-conversation-run.helpers"
import type {
  ExecuteEvaluationConversationRunJobPayload,
  ProcessEvaluationConversationRunRecordJobPayload,
} from "./evaluation-conversation-run.types"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunStatusNotifierService } from "./evaluation-conversation-run-status-notifier.service"
import { EvaluationConversationRunRecord } from "./records/evaluation-conversation-run-record.entity"

const BATCH_SIZE = 500

@Injectable()
export class EvaluationConversationRunStarterService {
  private readonly logger = new Logger(EvaluationConversationRunStarterService.name)
  private readonly runConnectRepository: ConnectRepository<EvaluationConversationRun>
  private readonly runRecordConnectRepository: ConnectRepository<EvaluationConversationRunRecord>
  private readonly datasetConnectRepository: ConnectRepository<EvaluationConversationDataset>
  private readonly agentConnectRepository: ConnectRepository<Agent>
  private readonly agentSettingsConnectRepository: ConnectRepository<AgentSettings>

  constructor(
    @InjectRepository(EvaluationConversationRun)
    runRepository: Repository<EvaluationConversationRun>,
    @InjectRepository(EvaluationConversationRunRecord)
    runRecordRepository: Repository<EvaluationConversationRunRecord>,
    @InjectRepository(EvaluationConversationDataset)
    datasetRepository: Repository<EvaluationConversationDataset>,
    @InjectRepository(Agent)
    agentRepository: Repository<Agent>,
    @InjectRepository(AgentSettings)
    agentSettingsRepository: Repository<AgentSettings>,
    @InjectQueue(EVALUATION_CONVERSATION_RUN_QUEUE_NAME)
    private readonly queue: Queue<ProcessEvaluationConversationRunRecordJobPayload>,
    private readonly statusNotifierService: EvaluationConversationRunStatusNotifierService,
    private readonly datasetRecordRepository: EvaluationConversationDatasetRecordRepository,
  ) {
    this.runConnectRepository = new ConnectRepository(runRepository, "evaluationConversationRun")
    this.runRecordConnectRepository = new ConnectRepository(
      runRecordRepository,
      "evaluationConversationRunRecord",
    )
    this.datasetConnectRepository = new ConnectRepository(
      datasetRepository,
      "evaluationConversationDataset",
    )
    this.agentConnectRepository = new ConnectRepository(agentRepository, "agent")
    this.agentSettingsConnectRepository = new ConnectRepository(
      agentSettingsRepository,
      "agentSettings",
    )
  }

  async startRun(payload: ExecuteEvaluationConversationRunJobPayload): Promise<void> {
    const { evaluationConversationRunId, organizationId, projectId } = payload
    const connectScope: RequiredConnectScope = { organizationId, projectId }

    const run = await this.runConnectRepository.getOneById(
      connectScope,
      evaluationConversationRunId,
    )
    if (!run) {
      throw new NotFoundException(
        `Evaluation conversation run with id ${evaluationConversationRunId} not found`,
      )
    }

    // Only pending runs may fan out. Without this guard, an execute job picked
    // up after a cancel (or a re-enqueued job after queue cleanup) would
    // resurrect the run: create records and flip it back to "running".
    if (run.status !== "pending") {
      this.logger.log(
        `Evaluation run ${run.id} is "${run.status}" (expected "pending"); skipping fan-out`,
      )
      return
    }

    const datasetRecords = await this.failRunIfThrows(connectScope, run, () =>
      this.loadDatasetRecords(connectScope, run, payload),
    )

    if (datasetRecords.length === 0) {
      // Nothing to enqueue: complete the run immediately, otherwise no worker would
      // ever move it out of "running".
      run.summary = { total: 0, graded: 0, errors: 0, running: 0, averageScore: null }
      run.status = "completed"
      if (!(await this.writeRunProgress(connectScope, run, { from: ["pending"] }))) {
        this.logger.log(`Evaluation run ${run.id} left "pending" while it started; not completed`)
        return
      }
      await this.statusNotifierService.notifyRunStatusChanged({
        evaluationConversationRunId: run.id,
        organizationId: run.organizationId,
        projectId: run.projectId,
        status: run.status,
        summary: run.summary,
        updatedAt: run.updatedAt.getTime(),
      })
      return
    }

    // Validation only: the processor reloads the pinned agent + settings per
    // record, but failing here avoids fanning out hundreds of doomed jobs.
    await this.failRunIfThrows(connectScope, run, async () => {
      const agent = await this.agentConnectRepository.getOneById(connectScope, run.agentId)
      if (!agent) {
        throw new NotFoundException(`Agent with id ${run.agentId} not found`)
      }

      const agentSettings = await this.agentSettingsConnectRepository.getOneById(
        connectScope,
        run.agentSettingsId,
      )
      if (!agentSettings) {
        throw new NotFoundException(`AgentSettings with id ${run.agentSettingsId} not found`)
      }
    })

    const runRecords: EvaluationConversationRunRecord[] = []

    try {
      // Create all run records and persist the run summary BEFORE enqueueing any job:
      // a fast worker recomputes the summary as soon as it picks a job up and would
      // otherwise race a run whose summary is still null.
      for (const batch of batchArray(datasetRecords, BATCH_SIZE)) {
        const batchRunRecords = await this.runRecordConnectRepository.createAndSaveMany({
          connectScope,
          entities: batch.map((datasetRecord) => ({
            evaluationConversationRunId: run.id,
            evaluationConversationDatasetRecordId: datasetRecord.id,
            status: "running" as const,
            // Snapshot the dataset record content at fan-out time.
            input: datasetRecord.input,
            expectedOutput: datasetRecord.expectedOutput,
            output: null,
            score: null,
            errorDetails: null,
            traceId: null,
          })),
          chunkSize: BATCH_SIZE,
        })
        runRecords.push(...batchRunRecords)
      }

      run.summary = {
        total: runRecords.length,
        graded: 0,
        errors: 0,
        running: runRecords.length,
        averageScore: null,
      }
      run.status = "running"
      // Only from "pending", before any job is enqueued: a cancel that landed since the run was
      // loaded stays, and its records are cancelled as a cancel leaves them.
      if (!(await this.writeRunProgress(connectScope, run, { from: ["pending"] }))) {
        this.logger.log(`Evaluation run ${run.id} left "pending" while it started; not enqueued`)
        await this.cancelRunningRecords(connectScope, run)
        return
      }

      await Promise.all(
        batchArray(runRecords, BATCH_SIZE).map((batch) =>
          this.queue.addBulk(
            batch.map((runRecord) => ({
              name: EVALUATION_CONVERSATION_RUN_RECORD_JOB_NAME,
              data: {
                evaluationConversationRun: run,
                runRecordId: runRecord.id,
                connectScope,
              },
              opts: { jobId: runRecord.id },
            })),
          ),
        ),
      )
    } catch (error) {
      this.logger.error(
        `Failed to start evaluation run ${run.id}: ${error instanceof Error ? error.message : String(error)}`,
      )
      run.status = "failed"
      if (await this.writeRunProgress(connectScope, run, { from: ["pending", "running"] })) {
        await Promise.all(
          runRecords.map((runRecord) => {
            runRecord.status = "error"
            return this.runRecordConnectRepository.saveOne(runRecord)
          }),
        )
      } else {
        // Cancelled meanwhile: it stays cancelled, and so do its records.
        await this.cancelRunningRecords(connectScope, run)
      }

      throw new UnprocessableEntityException(
        `Failed to start evaluation run ${run.id}. Error: ${error instanceof Error ? error.message : "No error message"}`,
      )
    }
  }

  /**
   * Runs what loads the inputs of a run before its records exist. When it throws, the run is
   * marked "failed" and its status announced, so that it does not stay "pending" for ever; then
   * the error is thrown again.
   */
  private async failRunIfThrows<T>(
    connectScope: RequiredConnectScope,
    run: EvaluationConversationRun,
    load: () => Promise<T>,
  ): Promise<T> {
    try {
      return await load()
    } catch (error) {
      this.logger.error(
        `Failed to load the inputs of evaluation run ${run.id}: ${error instanceof Error ? error.message : String(error)}`,
      )
      await this.markRunFailedAtBest(connectScope, run)
      throw error
    }
  }

  /** Marks a run that has not started "failed". A failure is logged: the caller's error is thrown. */
  private async markRunFailedAtBest(
    connectScope: RequiredConnectScope,
    run: EvaluationConversationRun,
  ): Promise<void> {
    try {
      // Only a run still pending: one cancelled meanwhile stays cancelled.
      const updatedCount = await this.runConnectRepository.updateManyBy({
        connectScope,
        where: { id: run.id, status: "pending" },
        fields: { status: "failed" },
      })
      if (updatedCount === 0) return
      run.status = "failed"
      run.updatedAt = new Date()
      await this.statusNotifierService.notifyRunStatusChanged({
        evaluationConversationRunId: run.id,
        organizationId: run.organizationId,
        projectId: run.projectId,
        status: run.status,
        summary: run.summary,
        updatedAt: run.updatedAt.getTime(),
      })
    } catch (markError) {
      this.logger.error(
        `Failed to mark evaluation run ${run.id} as failed: ${markError instanceof Error ? markError.message : String(markError)}`,
      )
    }
  }

  private async loadDatasetRecords(
    connectScope: RequiredConnectScope,
    run: EvaluationConversationRun,
    {
      recordLimit,
      datasetRecordIds,
    }: Pick<ExecuteEvaluationConversationRunJobPayload, "recordLimit" | "datasetRecordIds">,
  ): Promise<EvaluationConversationDatasetRecord[]> {
    const dataset = await this.datasetConnectRepository.getOneById(
      connectScope,
      run.evaluationConversationDatasetId,
    )
    if (!dataset) {
      throw new NotFoundException(
        `Evaluation conversation dataset with id ${run.evaluationConversationDatasetId} not found`,
      )
    }

    // The records the run's series fixed, when it has some, in its order: a record deleted since is
    // skipped. Otherwise the records of the run's subset alone, when it has one, in the order they
    // were added: a limited run asks the first ones.
    return datasetRecordIds
      ? this.datasetRecordRepository.findByIdsInOrder(connectScope, {
          datasetId: dataset.id,
          recordIds: datasetRecordIds,
        })
      : this.datasetRecordRepository.findForRun(connectScope, {
          datasetId: dataset.id,
          subsetId: run.evaluationConversationDatasetSubsetId,
          limit: recordLimit ?? null,
        })
  }

  /**
   * Writes the status and the summary of a run, and nothing else, when the run is still in one of
   * the given statuses. A full save of the run loaded at the start would write back what changed
   * meanwhile, such as the description a person wrote while the records were created, or a
   * cancel. Tells whether the run was written.
   */
  private async writeRunProgress(
    connectScope: RequiredConnectScope,
    run: EvaluationConversationRun,
    { from }: { from: EvaluationConversationRunStatus[] },
  ): Promise<boolean> {
    const updatedCount = await this.runConnectRepository.updateManyBy({
      connectScope,
      where: { id: run.id, status: In(from) },
      fields: { status: run.status, summary: run.summary },
    })
    run.updatedAt = new Date()
    return updatedCount > 0
  }

  /** Cancels the running records of a run cancelled while it started, as a cancel does. */
  private async cancelRunningRecords(
    connectScope: RequiredConnectScope,
    run: EvaluationConversationRun,
  ): Promise<void> {
    await this.runRecordConnectRepository.updateManyBy({
      connectScope,
      where: { evaluationConversationRunId: run.id, status: "running" },
      fields: { status: "cancelled" },
    })
  }
}
