import { Inject, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import { In, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import type { LLMFeatures } from "@/common/interfaces/llm-provider.interface"
import { Agent } from "@/domains/agents/agent.entity"
import { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import { toAgentWithSettingsRunJobPayload } from "@/domains/agents/shared/agent-with-settings-run.helper"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ProjectRepository } from "@/domains/projects/project.repository"
import { EvaluationExtractionDataset } from "../datasets/evaluation-extraction-dataset.entity"
import {
  EvaluationExtractionRun,
  type EvaluationExtractionRunKeyMapping,
} from "./evaluation-extraction-run.entity"
import {
  EVALUATION_EXTRACTION_RUN_BATCH_SERVICE,
  type EvaluationExtractionRunBatchService,
} from "./evaluation-extraction-run-batch.interface"
import { EvaluationExtractionRunRecord } from "./records/evaluation-extraction-run-record.entity"

const BATCH_SIZE = 500

@Injectable()
export class EvaluationExtractionRunsService {
  private readonly runConnectRepository: ConnectRepository<EvaluationExtractionRun>
  private readonly runRecordConnectRepository: ConnectRepository<EvaluationExtractionRunRecord>
  private readonly datasetConnectRepository: ConnectRepository<EvaluationExtractionDataset>
  private readonly agentConnectRepository: ConnectRepository<Agent>
  private readonly agentSettingsConnectRepository: ConnectRepository<AgentSettings>

  constructor(
    @InjectRepository(EvaluationExtractionRun)
    evaluationExtractionRunRepository: Repository<EvaluationExtractionRun>,
    @InjectRepository(EvaluationExtractionRunRecord)
    evaluationExtractionRunRecordRepository: Repository<EvaluationExtractionRunRecord>,
    @InjectRepository(EvaluationExtractionDataset)
    evaluationExtractionDatasetRepository: Repository<EvaluationExtractionDataset>,
    @InjectRepository(Agent)
    agentRepository: Repository<Agent>,
    @InjectRepository(AgentSettings)
    agentSettingsRepository: Repository<AgentSettings>,
    @Inject(EVALUATION_EXTRACTION_RUN_BATCH_SERVICE)
    private readonly batchService: EvaluationExtractionRunBatchService,
    private readonly projectRepository: ProjectRepository,
  ) {
    this.runConnectRepository = new ConnectRepository(
      evaluationExtractionRunRepository,
      "evaluationExtractionRun",
    )
    this.runRecordConnectRepository = new ConnectRepository(
      evaluationExtractionRunRecordRepository,
      "evaluationExtractionRunRecord",
    )
    this.datasetConnectRepository = new ConnectRepository(
      evaluationExtractionDatasetRepository,
      "evaluationExtractionDataset",
    )
    this.agentConnectRepository = new ConnectRepository(agentRepository, "agent")
    this.agentSettingsConnectRepository = new ConnectRepository(
      agentSettingsRepository,
      "agentSettings",
    )
  }

  async createRun({
    connectScope,
    fields,
  }: {
    connectScope: RequiredConnectScope
    fields: {
      evaluationExtractionDatasetId: string
      agentId: string
      agentSettingsId: string
      keyMapping: EvaluationExtractionRunKeyMapping
    }
  }): Promise<EvaluationExtractionRun> {
    await this.validateRunFields({ connectScope, fields })

    return this.runConnectRepository.createAndSave(connectScope, {
      evaluationExtractionDatasetId: fields.evaluationExtractionDatasetId,
      agentId: fields.agentId,
      agentSettingsId: fields.agentSettingsId,
      keyMapping: fields.keyMapping,
      status: "pending",
      summary: null,
    })
  }

  /**
   * Checks what starts a run, or a series of runs: the dataset of the scope and its extraction
   * agent.
   */
  async validateRunFields({
    connectScope,
    fields,
  }: {
    connectScope: RequiredConnectScope
    fields: { evaluationExtractionDatasetId: string; agentId: string }
  }): Promise<void> {
    // Ensure dataset exists and belongs to the same project/organization before creating run to avoid orphaned runs and to validate access upfront
    await this.getDataset({ id: fields.evaluationExtractionDatasetId, connectScope })

    const agent = await this.agentConnectRepository.getOneById(connectScope, fields.agentId)
    if (!agent) {
      throw new NotFoundException(`Agent with id ${fields.agentId} not found`)
    }

    if (agent.type !== "extraction") {
      throw new UnprocessableEntityException(
        "Only extraction agents can be used for evaluation runs",
      )
    }
  }

  async getDataset({
    id,
    connectScope,
  }: {
    id: string
    connectScope: RequiredConnectScope
  }): Promise<EvaluationExtractionDataset> {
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
  }): Promise<EvaluationExtractionRun | null> {
    // Run responses expose the pinned agent-settings revision.
    return this.runConnectRepository.getOneById(connectScope, runId, {
      relations: ["agentSettings"],
    })
  }

  async markRunCancelled({
    evaluationExtractionRun,
    connectScope,
  }: {
    connectScope: RequiredConnectScope
    evaluationExtractionRun: EvaluationExtractionRun
  }): Promise<EvaluationExtractionRun> {
    if (
      // Only allow cancelling runs that are currently pending or running. Completed, failed or cancelled runs cannot be cancelled (again)
      ["pending", "running"].indexOf(evaluationExtractionRun.status) === -1
    ) {
      throw new UnprocessableEntityException(
        `Evaluation run is in status "${evaluationExtractionRun.status}" and cannot be cancelled`,
      )
    }

    // Targeted update instead of saving the given entity, which may be stale (a series cancel
    // passes the runs it loaded at the start of the request): a full save would write back its
    // status and summary over those a worker committed since. The status filter keeps the
    // transition atomic if a worker completes the run concurrently.
    await this.runConnectRepository.updateManyBy({
      connectScope,
      where: { id: evaluationExtractionRun.id, status: In(["pending", "running"]) },
      fields: { status: "cancelled" },
    })

    await this.runRecordConnectRepository.updateManyBy({
      connectScope,
      where: { evaluationExtractionRunId: evaluationExtractionRun.id, status: "running" },
      fields: { status: "cancelled" },
    })

    const cancelledRun = await this.runConnectRepository.getOneById(
      connectScope,
      evaluationExtractionRun.id,
      // The response DTO exposes the pinned agent-settings revision.
      { relations: ["agentSettings"] },
    )
    if (!cancelledRun) {
      throw new NotFoundException(
        `Evaluation extraction run with id ${evaluationExtractionRun.id} not found`,
      )
    }
    return cancelledRun
  }

  async listRuns({
    connectScope,
  }: {
    connectScope: RequiredConnectScope
  }): Promise<EvaluationExtractionRun[]> {
    const runs = await this.runConnectRepository.find(connectScope, {
      // Run responses expose the pinned agent-settings revision.
      relations: { agentSettings: true },
      order: { createdAt: "DESC" },
    })
    return runs
  }

  async getRunRecords({
    connectScope,
    runId,
  }: {
    connectScope: RequiredConnectScope
    runId: string
  }): Promise<EvaluationExtractionRunRecord[]> {
    return this.runRecordConnectRepository.find(connectScope, {
      where: { evaluationExtractionRunId: runId },
      order: { createdAt: "ASC" },
    })
  }

  async getRunRecordsPaginated({
    connectScope,
    runId,
    page,
    limit,
    columnFilters,
    sortBy,
    sortOrder,
  }: {
    connectScope: RequiredConnectScope
    runId: string
    page: number
    limit: number
    columnFilters?: Record<string, string>
    sortBy?: string
    sortOrder?: "asc" | "desc"
  }): Promise<{ records: EvaluationExtractionRunRecord[]; total: number }> {
    const alias = "evaluationExtractionRunRecord"
    const datasetRecordAlias = "datasetRecord"

    const query = this.runRecordConnectRepository
      .newQueryBuilderWithConnectScope(connectScope)
      .leftJoinAndSelect(`${alias}.evaluationExtractionDatasetRecord`, datasetRecordAlias)
      .andWhere(`${alias}.evaluation_extraction_run_id = :runId`, { runId })

    const safeKeyPattern = /^[a-zA-Z0-9_-]+$/

    if (columnFilters) {
      for (const [columnId, filterValue] of Object.entries(columnFilters)) {
        if (!filterValue) continue
        const paramName = `filter_${columnId.replace(/[^a-zA-Z0-9_]/g, "_")}`

        if (columnId === "status") {
          query.andWhere(`${alias}.status ILIKE :${paramName}`, {
            [paramName]: `%${filterValue}%`,
          })
        } else if (columnId === "errorDetails") {
          query.andWhere(`${alias}.error_details ILIKE :${paramName}`, {
            [paramName]: `%${filterValue}%`,
          })
        } else if (columnId.startsWith("input_") && safeKeyPattern.test(columnId.slice(6))) {
          const dataKey = columnId.slice(6)
          query.andWhere(`${datasetRecordAlias}.data ->> '${dataKey}' ILIKE :${paramName}`, {
            [paramName]: `%${filterValue}%`,
          })
        } else if (columnId.startsWith("target_") && safeKeyPattern.test(columnId.slice(7))) {
          const comparisonKey = columnId.slice(7)
          query.andWhere(
            `${alias}.comparison -> '${comparisonKey}' ->> 'groundTruth' ILIKE :${paramName}`,
            { [paramName]: `%${filterValue}%` },
          )
        } else if (columnId.startsWith("agent_") && safeKeyPattern.test(columnId.slice(6))) {
          const comparisonKey = columnId.slice(6)
          query.andWhere(
            `${alias}.comparison -> '${comparisonKey}' ->> 'agentValue' ILIKE :${paramName}`,
            { [paramName]: `%${filterValue}%` },
          )
        }
      }
    }

    // TypeORM's getManyAndCount with joins resolves orderBy expressions via
    // findColumnWithPropertyPath, which expects entity property names (createdAt),
    // not database column names (created_at). For JSON/JSONB path expressions that
    // can't map to a property, use addSelect with an alias so TypeORM resolves
    // the orderBy via the select alias instead.
    const sortAlias = "__sort_val"
    if (sortBy) {
      const direction = sortOrder === "asc" ? "ASC" : "DESC"
      if (sortBy === "status") {
        query.orderBy(`${alias}.status`, direction)
      } else if (sortBy === "errorDetails") {
        query.orderBy(`${alias}.errorDetails`, direction)
      } else if (sortBy.startsWith("input_") && safeKeyPattern.test(sortBy.slice(6))) {
        const dataKey = sortBy.slice(6)
        query.addSelect(`${datasetRecordAlias}.data ->> '${dataKey}'`, sortAlias)
        query.orderBy(sortAlias, direction)
      } else if (sortBy.startsWith("target_") && safeKeyPattern.test(sortBy.slice(7))) {
        const comparisonKey = sortBy.slice(7)
        query.addSelect(`${alias}.comparison -> '${comparisonKey}' ->> 'groundTruth'`, sortAlias)
        query.orderBy(sortAlias, direction)
      } else if (sortBy.startsWith("agent_") && safeKeyPattern.test(sortBy.slice(6))) {
        const comparisonKey = sortBy.slice(6)
        query.addSelect(`${alias}.comparison -> '${comparisonKey}' ->> 'agentValue'`, sortAlias)
        query.orderBy(sortAlias, direction)
      } else {
        query.orderBy(`${alias}.createdAt`, "ASC")
      }
    } else {
      query.orderBy(`${alias}.createdAt`, "ASC")
    }
    // Records with the same sort value keep one order, the same in every run of the dataset, so
    // a page holds the same records from one read to the next and the runs compare page by page.
    query.addOrderBy(`${alias}.evaluationExtractionDatasetRecordId`, "ASC")

    query.skip(page * limit).take(limit)

    const [records, total] = await query.getManyAndCount()

    return { records, total }
  }

  async enqueueExecuteRun({
    evaluationExtractionRun,
    connectScope,
    recordLimit,
    datasetRecordIds,
  }: {
    evaluationExtractionRun: EvaluationExtractionRun
    connectScope: RequiredConnectScope
    recordLimit?: number | null
    datasetRecordIds?: string[] | null
  }): Promise<void> {
    await this.batchService.enqueueExecuteRun({
      evaluationExtractionRunId: evaluationExtractionRun.id,
      organizationId: connectScope.organizationId,
      projectId: connectScope.projectId,
      recordLimit: recordLimit ?? null,
      datasetRecordIds: datasetRecordIds ?? null,
    })
  }

  private async getAgentForRun({
    connectScope,
    evaluationExtractionRun,
  }: {
    connectScope: RequiredConnectScope
    evaluationExtractionRun: EvaluationExtractionRun
  }): Promise<{ agent: Agent; agentSettings: AgentSettings }> {
    const { agentId, agentSettingsId } = evaluationExtractionRun
    const agent = await this.agentConnectRepository.getOneById(connectScope, agentId)
    if (!agent) {
      throw new NotFoundException(`Agent with id ${agentId} not found`)
    }
    // A retry continues an existing run, so it reuses the exact settings version the
    // run is pinned to, the way the run starter does. Re-resolving the highest
    // revision picked up the draft an author was editing, and could also switch a
    // run to another version halfway through (#636).
    const agentSettings = await this.agentSettingsConnectRepository.getOneById(
      connectScope,
      agentSettingsId,
    )
    if (!agentSettings)
      throw new NotFoundException(`AgentSettings with id ${agentSettingsId} not found`)

    return { agent, agentSettings }
  }

  async retryRun({
    evaluationExtractionRun,
    connectScope,
  }: {
    evaluationExtractionRun: EvaluationExtractionRun
    connectScope: RequiredConnectScope
  }): Promise<void> {
    const dataset = await this.getDataset({
      id: evaluationExtractionRun.evaluationExtractionDatasetId,
      connectScope,
    })
    evaluationExtractionRun.status = "running"
    await this.runConnectRepository.saveOne(evaluationExtractionRun)

    const { agent, agentSettings } = await this.getAgentForRun({
      connectScope,
      evaluationExtractionRun,
    })
    const llmFeatures: LLMFeatures = await this.projectRepository.getLlmFeatures(connectScope)

    const unfinishedRecords = await this.runRecordConnectRepository.find(connectScope, {
      where: [
        { evaluationExtractionRunId: evaluationExtractionRun.id, status: "running" },
        { evaluationExtractionRunId: evaluationExtractionRun.id, status: "error" },
        { evaluationExtractionRunId: evaluationExtractionRun.id, status: "cancelled" },
      ],
    })

    const batches = batchArray(unfinishedRecords, BATCH_SIZE)

    try {
      await Promise.all(
        batches.map(
          async (batch) =>
            await this.batchService.retryRunRecords(
              batch.map((runRecord) => ({
                agentWithSettings: toAgentWithSettingsRunJobPayload({
                  agent,
                  agentSettings,
                  llmFeatures,
                }),
                connectScope,
                evaluationExtractionRun,
                runRecordId: runRecord.id,
                schemaMapping: dataset.schemaMapping,
              })),
            ),
        ),
      )
    } catch (error) {
      // If retrying fails, mark the run as failed to avoid leaving it in a limbo state
      evaluationExtractionRun.status = "failed"
      await this.runConnectRepository.saveOne(evaluationExtractionRun)

      throw new UnprocessableEntityException(
        `Failed to retry jobs for the evaluation run ${evaluationExtractionRun.id}. Error: ${error instanceof Error ? error.message : "No error message"}`,
      )
    }
  }

  async removePendingJobsForRun({
    evaluationExtractionRunId,
    connectScope,
  }: {
    evaluationExtractionRunId: string
    connectScope: RequiredConnectScope
  }): Promise<void> {
    const unfinishedRecords = await this.runRecordConnectRepository.find(connectScope, {
      where: { evaluationExtractionRunId, status: "running" },
    })

    const batches = batchArray(unfinishedRecords, BATCH_SIZE)

    try {
      // Remove the pending execute-run job first: a run cancelled or deleted
      // before the starter picks it up must not fan out records afterwards.
      await this.batchService.removePendingExecuteRun(evaluationExtractionRunId)
      await Promise.all(
        batches.map(
          async (batch) =>
            await this.batchService.removePendingRunRecords(batch.map((runRecord) => runRecord.id)),
        ),
      )
    } catch (error) {
      throw new UnprocessableEntityException(
        `Failed to remove pending jobs for the run ${evaluationExtractionRunId}. Error: ${error instanceof Error ? error.message : "No error message"}`,
      )
    }
  }

  async deleteRun({
    connectScope,
    evaluationExtractionRunId,
  }: {
    connectScope: RequiredConnectScope
    evaluationExtractionRunId: string
  }): Promise<void> {
    try {
      await this.removePendingJobsForRun({ connectScope, evaluationExtractionRunId })
    } catch {
      // Best-effort: proceed with delete even if job cleanup fails
    }

    await this.runRecordConnectRepository.deleteManyBy({
      connectScope,
      where: { evaluationExtractionRunId },
      softDelete: false,
    })

    const isDeleted = await this.runConnectRepository.deleteOneById({
      connectScope,
      id: evaluationExtractionRunId,
      softDelete: false,
    })

    if (!isDeleted) {
      throw new NotFoundException(
        `Evaluation extraction run with id ${evaluationExtractionRunId} not found`,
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
