import { Inject, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import { IsNull, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import type { BaseAgentSessionType } from "@/domains/agents/base-agent-sessions/base-agent-sessions.types"
import { toAgentWithSettingsRunJobPayload } from "@/domains/agents/shared/agent-with-settings-run.helper"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ProjectRepository } from "@/domains/projects/project.repository"
import type { AgentCsvExtractionRunColumnSchema } from "./agent-csv-extraction-run.entity"
import { AgentCsvExtractionRun } from "./agent-csv-extraction-run.entity"
import {
  AGENT_CSV_EXTRACTION_RUN_BATCH_SERVICE,
  type AgentCsvExtractionRunBatchService,
} from "./agent-csv-extraction-run-batch.interface"
import { AgentCsvExtractionRunRecord } from "./agent-csv-extraction-run-record.entity"
import type { RunRecordsPageQuery } from "./agent-csv-extraction-run-record.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentCsvExtractionRunRecordRepository } from "./agent-csv-extraction-run-record.repository"

const BATCH_SIZE = 500

@Injectable()
export class AgentCsvExtractionRunsService {
  private readonly runConnectRepository: ConnectRepository<AgentCsvExtractionRun>
  private readonly runRecordConnectRepository: ConnectRepository<AgentCsvExtractionRunRecord>

  constructor(
    @InjectRepository(AgentCsvExtractionRun)
    runRepository: Repository<AgentCsvExtractionRun>,
    @InjectRepository(AgentCsvExtractionRunRecord)
    runRecordRepository: Repository<AgentCsvExtractionRunRecord>,
    @Inject(AGENT_CSV_EXTRACTION_RUN_BATCH_SERVICE)
    private readonly batchService: AgentCsvExtractionRunBatchService,
    private readonly projectRepository: ProjectRepository,
    private readonly runRecordPages: AgentCsvExtractionRunRecordRepository,
  ) {
    this.runConnectRepository = new ConnectRepository(runRepository, "agentCsvExtractionRun")
    this.runRecordConnectRepository = new ConnectRepository(
      runRecordRepository,
      "agentCsvExtractionRunRecord",
    )
  }

  async createRun({
    connectScope,
    fields,
  }: {
    connectScope: RequiredConnectScope
    fields: {
      agentId: string
      agentSettingsId: string
      csvDocumentId: string
      columnSchema: AgentCsvExtractionRunColumnSchema
      type: BaseAgentSessionType
      userId: string
    }
  }): Promise<AgentCsvExtractionRun> {
    return this.runConnectRepository.createAndSave(connectScope, {
      agentSettingsId: fields.agentSettingsId,
      csvDocumentId: fields.csvDocumentId,
      columnSchema: fields.columnSchema,
      type: fields.type,
      // Explicit rather than relying on the connectScope spread: org admins and owners have no
      // project membership, so the scope's userId is undefined for them.
      userId: fields.userId,
      status: "pending",
      summary: null,
      csvExportDocumentId: null,
    })
  }

  async getRun({
    connectScope,
    runId,
  }: {
    connectScope: RequiredConnectScope
    runId: string
  }): Promise<AgentCsvExtractionRun | null> {
    return this.runConnectRepository.getOneById(connectScope, runId)
  }

  async listRuns({
    connectScope,
    agentId,
    type,
    userId,
  }: {
    connectScope: RequiredConnectScope
    agentId: string
    type: BaseAgentSessionType
    userId: string
  }): Promise<AgentCsvExtractionRun[]> {
    // Per-user, like extraction agent sessions. Runs created before ownership was tracked have
    // no creator and stay visible to every member rather than vanishing from all lists.
    const scopedRun = { agentSettings: { agentId }, type }
    const runs = await this.runConnectRepository.find(connectScope, {
      where: [
        { ...scopedRun, userId },
        { ...scopedRun, userId: IsNull() },
      ],
      relations: { agentSettings: true },
      order: { createdAt: "DESC" },
    })
    return runs
  }

  async markRunCancelled({
    agentCsvExtractionRun,
    connectScope,
  }: {
    connectScope: RequiredConnectScope
    agentCsvExtractionRun: AgentCsvExtractionRun
  }): Promise<AgentCsvExtractionRun> {
    if (
      // Only allow cancelling runs that are currently pending or running. Completed, failed or cancelled runs cannot be cancelled (again)
      ["pending", "running"].indexOf(agentCsvExtractionRun.status) === -1
    ) {
      throw new UnprocessableEntityException(
        `Cannot cancel a run with status "${agentCsvExtractionRun.status}"`,
      )
    }
    agentCsvExtractionRun.status = "cancelled"

    await this.runRecordConnectRepository.updateManyBy({
      connectScope,
      where: { agentCsvExtractionRunId: agentCsvExtractionRun.id, status: "running" },
      fields: { status: "cancelled" },
    })

    await this.runConnectRepository.saveOne(agentCsvExtractionRun)
    const run = await this.runConnectRepository.getOneById(connectScope, agentCsvExtractionRun.id, {
      relations: ["agentSettings"],
    })
    if (!run) {
      throw new NotFoundException(`Agent CSV run with id ${agentCsvExtractionRun.id} not found`)
    }
    return run
  }

  async enqueueExecuteRun({
    agentCsvExtractionRun,
    connectScope,
    recordLimit,
  }: {
    agentCsvExtractionRun: AgentCsvExtractionRun
    connectScope: RequiredConnectScope
    recordLimit?: number | null
  }): Promise<void> {
    await this.batchService.enqueueExecuteRun({
      agentCsvExtractionRunId: agentCsvExtractionRun.id,
      organizationId: connectScope.organizationId,
      projectId: connectScope.projectId,
      recordLimit: recordLimit ?? null,
    })
  }

  async retryRun({
    agentCsvExtractionRun,
    connectScope,
    agent,
    agentSettings,
  }: {
    agentCsvExtractionRun: AgentCsvExtractionRun
    connectScope: RequiredConnectScope
    agent: import("@/domains/agents/agent.entity").Agent
    agentSettings: import("@/domains/agents/settings/agent-settings.entity").AgentSettings
  }): Promise<void> {
    agentCsvExtractionRun.status = "running"
    await this.runConnectRepository.saveOne(agentCsvExtractionRun)

    const unfinishedRecords = await this.runRecordConnectRepository.find(connectScope, {
      where: [
        { agentCsvExtractionRunId: agentCsvExtractionRun.id, status: "running" },
        { agentCsvExtractionRunId: agentCsvExtractionRun.id, status: "error" },
        { agentCsvExtractionRunId: agentCsvExtractionRun.id, status: "cancelled" },
      ],
    })

    const batches = batchArray(unfinishedRecords, BATCH_SIZE)
    const llmFeatures = await this.projectRepository.getLlmFeatures(connectScope)

    try {
      await Promise.all(
        batches.map(
          async (batch) =>
            await this.batchService.retryRunRecords(
              batch.map((runRecord) => ({
                agentCsvExtractionRun,
                runRecordId: runRecord.id,
                connectScope,
                columnSchema: agentCsvExtractionRun.columnSchema,
                agentWithSettings: toAgentWithSettingsRunJobPayload({
                  agent,
                  agentSettings,
                  llmFeatures,
                }),
              })),
            ),
        ),
      )
    } catch (error) {
      agentCsvExtractionRun.status = "failed"
      await this.runConnectRepository.saveOne(agentCsvExtractionRun)
      throw new UnprocessableEntityException(
        `Failed to retry jobs for run ${agentCsvExtractionRun.id}. Error: ${error instanceof Error ? error.message : "No error message"}`,
      )
    }
  }

  /** A page of a run's records, narrowed by the text of its columns and sorted (`RunRecordsPageQuery`). */
  getRunRecordsPaginated({
    connectScope,
    ...query
  }: RunRecordsPageQuery & {
    connectScope: RequiredConnectScope
  }): Promise<{ records: AgentCsvExtractionRunRecord[]; total: number }> {
    return this.runRecordPages.findPageOfRun(connectScope, query)
  }

  async removePendingJobsForRun({
    agentCsvExtractionRunId,
    connectScope,
  }: {
    agentCsvExtractionRunId: string
    connectScope: RequiredConnectScope
  }): Promise<void> {
    const unfinishedRecords = await this.runRecordConnectRepository.find(connectScope, {
      where: { agentCsvExtractionRunId, status: "running" },
    })

    const batches = batchArray(unfinishedRecords, BATCH_SIZE)

    // NOTE: Do not await -> shoot and forget -> it just kills workers jobs and nobody cares if it fails, the run will be marked as cancelled anyway
    batches.map(
      async (batch) =>
        await this.batchService.removePendingRunRecords(batch.map((runRecord) => runRecord.id)),
    )
  }

  async deleteRun({
    connectScope,
    agentCsvExtractionRunId,
  }: {
    connectScope: RequiredConnectScope
    agentCsvExtractionRunId: string
  }): Promise<void> {
    try {
      await this.removePendingJobsForRun({ connectScope, agentCsvExtractionRunId })
    } catch {
      // Best-effort: proceed with delete even if job cleanup fails
    }

    await this.runRecordConnectRepository.deleteManyBy({
      connectScope,
      where: { agentCsvExtractionRunId },
      softDelete: false,
    })

    const isDeleted = await this.runConnectRepository.deleteOneById({
      connectScope,
      id: agentCsvExtractionRunId,
      softDelete: false,
    })

    if (!isDeleted) {
      throw new NotFoundException(
        `Agent CSV extraction run with id ${agentCsvExtractionRunId} not found`,
      )
    }
  }
}

function batchArray<T>(array: T[], batchSize: number): T[][] {
  const batches: T[][] = []
  for (let i = 0; i < array.length; i += batchSize) {
    batches.push(array.slice(i, i + batchSize))
  }
  return batches
}
