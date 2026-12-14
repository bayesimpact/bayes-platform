import { InjectQueue } from "@nestjs/bullmq"
import { Injectable, Logger, NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import type { Queue } from "bullmq"
import { In, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { Agent } from "@/domains/agents/agent.entity"
import { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import { toAgentWithSettingsRunJobPayload } from "@/domains/agents/shared/agent-with-settings-run.helper"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ProjectRepository } from "@/domains/projects/project.repository"
import { EvaluationExtractionDataset } from "../datasets/evaluation-extraction-dataset.entity"
import { EvaluationExtractionDatasetRecord } from "../datasets/records/evaluation-extraction-dataset-record.entity"
import {
  EVALUATION_EXTRACTION_RUN_QUEUE_NAME,
  EVALUATION_EXTRACTION_RUN_RECORD_JOB_NAME,
} from "./evaluation-extraction-run.constants"
import {
  EvaluationExtractionRun,
  type EvaluationExtractionRunStatus,
} from "./evaluation-extraction-run.entity"
import type {
  ExecuteEvaluationExtractionRunJobPayload,
  ProcessEvaluationExtractionRunRecordJobPayload,
} from "./evaluation-extraction-run.types"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationExtractionRunProcessorService } from "./evaluation-extraction-run-processor.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationExtractionRunStatusNotifierService } from "./evaluation-extraction-run-status-notifier.service"
import { EvaluationExtractionRunRecord } from "./records/evaluation-extraction-run-record.entity"

const BATCH_SIZE = 500

@Injectable()
export class EvaluationExtractionRunStarterService {
  /**
   * The most dataset record ids one query loads. Postgres binds at most 65 535 parameters in a
   * query, and a series may fix more records than that. Tests lower it.
   */
  static datasetRecordIdsPerQuery = 10_000

  private readonly logger = new Logger(EvaluationExtractionRunStarterService.name)
  private readonly runConnectRepository: ConnectRepository<EvaluationExtractionRun>
  private readonly runRecordConnectRepository: ConnectRepository<EvaluationExtractionRunRecord>
  private readonly datasetConnectRepository: ConnectRepository<EvaluationExtractionDataset>
  private readonly datasetRecordConnectRepository: ConnectRepository<EvaluationExtractionDatasetRecord>
  private readonly agentConnectRepository: ConnectRepository<Agent>
  private readonly agentSettingsConnectRepository: ConnectRepository<AgentSettings>

  constructor(
    @InjectRepository(EvaluationExtractionRun)
    runRepository: Repository<EvaluationExtractionRun>,
    @InjectRepository(EvaluationExtractionRunRecord)
    runRecordRepository: Repository<EvaluationExtractionRunRecord>,
    @InjectRepository(EvaluationExtractionDataset)
    datasetRepository: Repository<EvaluationExtractionDataset>,
    @InjectRepository(EvaluationExtractionDatasetRecord)
    datasetRecordRepository: Repository<EvaluationExtractionDatasetRecord>,
    @InjectRepository(Agent)
    agentRepository: Repository<Agent>,
    @InjectRepository(AgentSettings)
    agentSettingsRepository: Repository<AgentSettings>,
    @InjectQueue(EVALUATION_EXTRACTION_RUN_QUEUE_NAME)
    private readonly queue: Queue<ProcessEvaluationExtractionRunRecordJobPayload>,
    private readonly projectRepository: ProjectRepository,
    private readonly processorService: EvaluationExtractionRunProcessorService,
    private readonly statusNotifierService: EvaluationExtractionRunStatusNotifierService,
  ) {
    this.runConnectRepository = new ConnectRepository(runRepository, "evaluationExtractionRun")
    this.runRecordConnectRepository = new ConnectRepository(
      runRecordRepository,
      "evaluationExtractionRunRecord",
    )
    this.datasetConnectRepository = new ConnectRepository(
      datasetRepository,
      "evaluationExtractionDataset",
    )
    this.datasetRecordConnectRepository = new ConnectRepository(
      datasetRecordRepository,
      "evaluationExtractionDatasetRecord",
    )
    this.agentConnectRepository = new ConnectRepository(agentRepository, "agent")
    this.agentSettingsConnectRepository = new ConnectRepository(
      agentSettingsRepository,
      "agentSettings",
    )
  }

  async startRun(payload: ExecuteEvaluationExtractionRunJobPayload): Promise<void> {
    const { evaluationExtractionRunId, organizationId, projectId } = payload
    const connectScope: RequiredConnectScope = { organizationId, projectId }

    const run = await this.runConnectRepository.getOneById(connectScope, evaluationExtractionRunId)
    if (!run) {
      throw new NotFoundException(
        `Evaluation extraction run with id ${evaluationExtractionRunId} not found`,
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

    const { dataset, datasetRecords, agent, agentSettings, llmFeatures } =
      await this.failRunIfThrows(connectScope, run, () =>
        this.loadRunInputs(connectScope, run, payload),
      )

    const runRecords: EvaluationExtractionRunRecord[] = []

    try {
      // Create all run records and move the run to "running" with its summary BEFORE enqueueing
      // any job: a fast worker recomputes the summary as soon as it picks a job up.
      for (const batch of batchArray(datasetRecords, BATCH_SIZE)) {
        const batchRunRecords = await this.runRecordConnectRepository.createAndSaveMany({
          connectScope,
          entities: batch.map((datasetRecord) => ({
            evaluationExtractionRunId: run.id,
            evaluationExtractionDatasetRecordId: datasetRecord.id,
            status: "running" as const,
            errorDetails: null,
            traceId: null,
          })),
          chunkSize: BATCH_SIZE,
        })
        runRecords.push(...batchRunRecords)
      }

      run.summary = {
        total: runRecords.length,
        perfectMatches: 0,
        mismatches: 0,
        errors: 0,
        running: runRecords.length,
      }
      run.status = "running"
      // Only from "pending": a cancel that landed since the run was loaded stays, and its records
      // are cancelled as a cancel leaves them.
      if (!(await this.writeRunProgress(connectScope, run, { from: ["pending"] }))) {
        this.logger.log(`Evaluation run ${run.id} left "pending" while it started; not enqueued`)
        await this.cancelRunningRecords(connectScope, run)
        return
      }

      await Promise.all(
        batchArray(runRecords, BATCH_SIZE).map((batch) =>
          this.queue.addBulk(
            batch.map((runRecord) => ({
              name: EVALUATION_EXTRACTION_RUN_RECORD_JOB_NAME,
              data: {
                evaluationExtractionRun: run,
                runRecordId: runRecord.id,
                connectScope,
                schemaMapping: dataset.schemaMapping,
                agentWithSettings: toAgentWithSettingsRunJobPayload({
                  agent,
                  agentSettings,
                  llmFeatures,
                }),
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

    // A dataset with no record gives no run record. A finished record job is what ends a run, so
    // this one would stay "running" for ever: end it now.
    if (runRecords.length === 0) {
      await this.processorService.recomputeSummaryAndMaybeComplete({
        connectScope,
        evaluationExtractionRunId: run.id,
      })
    }
  }

  /**
   * Writes the status and the summary of a run, and nothing else, when the run is still in one of
   * the given statuses. A full save of the run loaded at the start would write back what changed
   * meanwhile, such as a cancel. Tells whether the run was written.
   */
  private async writeRunProgress(
    connectScope: RequiredConnectScope,
    run: EvaluationExtractionRun,
    { from }: { from: EvaluationExtractionRunStatus[] },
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
    run: EvaluationExtractionRun,
  ): Promise<void> {
    await this.runRecordConnectRepository.updateManyBy({
      connectScope,
      where: { evaluationExtractionRunId: run.id, status: "running" },
      fields: { status: "cancelled" },
    })
  }

  /** What the run reads before its records exist: its dataset and records, agent and settings. */
  private async loadRunInputs(
    connectScope: RequiredConnectScope,
    run: EvaluationExtractionRun,
    {
      recordLimit,
      datasetRecordIds,
    }: Pick<ExecuteEvaluationExtractionRunJobPayload, "recordLimit" | "datasetRecordIds">,
  ) {
    const dataset = await this.datasetConnectRepository.getOneById(
      connectScope,
      run.evaluationExtractionDatasetId,
    )
    if (!dataset) {
      throw new NotFoundException(
        `Evaluation extraction dataset with id ${run.evaluationExtractionDatasetId} not found`,
      )
    }

    const datasetRecords = datasetRecordIds
      ? await this.findGivenDatasetRecords(connectScope, dataset.id, datasetRecordIds)
      : await this.findLimitedDatasetRecords(connectScope, dataset.id, recordLimit)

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
    const llmFeatures = await this.projectRepository.getLlmFeatures(connectScope)

    return { dataset, datasetRecords, agent, agentSettings, llmFeatures }
  }

  /**
   * Runs what loads the inputs of a run before its records exist. When it throws, the run is
   * marked "failed" and its status announced, so that it does not stay "pending" for ever; then
   * the error is thrown again.
   */
  private async failRunIfThrows<T>(
    connectScope: RequiredConnectScope,
    run: EvaluationExtractionRun,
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
    run: EvaluationExtractionRun,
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
        evaluationExtractionRunId: run.id,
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

  /**
   * The records a series fixed, in its order. A record deleted since is skipped. The ids are
   * loaded in chunks, each one query.
   */
  private async findGivenDatasetRecords(
    connectScope: RequiredConnectScope,
    datasetId: string,
    datasetRecordIds: string[],
  ): Promise<EvaluationExtractionDatasetRecord[]> {
    const foundRecords: EvaluationExtractionDatasetRecord[] = []
    // One id given twice gives one record, as one query would.
    for (const idChunk of batchArray(
      [...new Set(datasetRecordIds)],
      EvaluationExtractionRunStarterService.datasetRecordIdsPerQuery,
    )) {
      const chunkRecords = await this.datasetRecordConnectRepository.find(connectScope, {
        where: { evaluationExtractionDatasetId: datasetId, id: In(idChunk) },
      })
      foundRecords.push(...chunkRecords)
    }
    const positionById = new Map(datasetRecordIds.map((recordId, position) => [recordId, position]))
    return foundRecords.sort(
      (first, second) => (positionById.get(first.id) ?? 0) - (positionById.get(second.id) ?? 0),
    )
  }

  private async findLimitedDatasetRecords(
    connectScope: RequiredConnectScope,
    datasetId: string,
    recordLimit: number | null,
  ): Promise<EvaluationExtractionDatasetRecord[]> {
    const allDatasetRecords = await this.datasetRecordConnectRepository.find(connectScope, {
      where: { evaluationExtractionDatasetId: datasetId },
    })
    return recordLimit != null ? allDatasetRecords.slice(0, recordLimit) : allDatasetRecords
  }
}

function batchArray<T>(array: T[], batchSize: number): T[][] {
  const batches: T[][] = []
  for (let start = 0; start < array.length; start += batchSize) {
    batches.push(array.slice(start, start + batchSize))
  }
  return batches
}
