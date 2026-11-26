import type {
  AgentModel,
  EvaluationConversationRunRecordStatusDto,
  EvaluationConversationRunStatusDto,
  EvaluationConversationRunSummaryDto,
} from "@bayes-platform/api-contracts"
import { Injectable, NotFoundException } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConfigService } from "@nestjs/config"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { getAppPublicUrl } from "@/config/app-public-url"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ActivitiesService } from "@/domains/activities/activities.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"
import type { EvaluationConversationDatasetSubsetWithCount } from "@/domains/evaluations/conversation/datasets/evaluation-conversation-datasets.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationDatasetsService } from "@/domains/evaluations/conversation/datasets/evaluation-conversation-datasets.service"
import type {
  EvaluationConversationDatasetRecordOrigin,
  EvaluationConversationDatasetRecordStatus,
} from "@/domains/evaluations/conversation/datasets/records/evaluation-conversation-dataset-record.types"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationJudgeInstructionsService } from "@/domains/evaluations/conversation/judge-instructions/evaluation-judge-instructions.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunsService } from "@/domains/evaluations/conversation/runs/evaluation-conversation-runs.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ProjectRepository } from "@/domains/projects/project.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { PermissionService } from "@/domains/rbac/permission.service"
import {
  AGENT_READ_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_READ_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_READ_PERMISSION,
  EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION,
  EVALUATION_JUDGE_INSTRUCTION_CREATE_PERMISSION,
  EVALUATION_JUDGE_INSTRUCTION_READ_PERMISSION,
} from "@/domains/rbac/rbac.constants"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { McpAgentToolsService, type McpCaller, type McpResult } from "./mcp-agent-tools.service"

/** A stored version of an agent's settings, as the agents domain returns it. */
type AgentSettings = Awaited<ReturnType<AgentSettingsService["getById"]>>

/** Saved instructions for the judge, with who saved them, as the evaluations domain returns them. */
type JudgeInstruction = Awaited<ReturnType<EvaluationJudgeInstructionsService["getInstruction"]>>

/** A run as the evaluations domain returns it. */
type EvaluationConversationRun = NonNullable<
  Awaited<ReturnType<EvaluationConversationRunsService["getRun"]>>
>

/** The grantable permission behind the dataset tools (ADR 0028). */
export const MCP_DATASET_PERMISSION = EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION

/** The grantable permission behind the run tools and the judge instruction tools (ADR 0028). */
export const MCP_RUN_PERMISSION = EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION

/** Same answer for a missing project, one outside the grant and one the caller cannot use. */
export const EVALUATION_PROJECT_NOT_FOUND_ERROR =
  "Project not found, or you are not allowed to use its evaluations. Call list_projects to see the projects you can use."

/** Same answer for a missing dataset and one of another project. */
export const DATASET_NOT_FOUND_ERROR =
  "Dataset not found in this project. Call list_evaluation_datasets to see its datasets."

/** Same answer for a missing run and one of another project. */
export const RUN_NOT_FOUND_ERROR =
  "Evaluation run not found in this project. Call list_evaluation_runs to see its runs."

/** Same answer for missing saved instructions and those of another project. */
export const JUDGE_INSTRUCTION_NOT_FOUND_ERROR =
  "Judge instructions not found in this project. Call list_judge_instructions to see its saved instructions."

/** Same answer for a missing agent, one of another project and one whose version the caller cannot see. */
export const EVALUATED_AGENT_NOT_FOUND_ERROR =
  "Agent or version not found, or you are not allowed to evaluate it. Call get_agent to see the versions you can use."

/** For a person who sees the draft: a run evaluates a saved version only. */
export const EVALUATED_VERSION_IS_DRAFT_ERROR =
  "This version is a draft, and a run evaluates a saved version only. Call save_agent_version to save the draft, then run the evaluation again with its savedRevision."

/** Same answer for a missing subset and one of another dataset or project. */
export const SUBSET_NOT_FOUND_ERROR =
  "Subset not found in this dataset. Call list_evaluation_datasets to see the subsets of each dataset."

/** A run of a subset with no record would end at once, with no score. */
export const EMPTY_SUBSET_ERROR =
  "This subset has no record, so a run of it would evaluate nothing. Call add_dataset_records with its subsetId first, then run the evaluation again."

/** A named part of a dataset: some of its records, which a run can ask alone. */
export type McpEvaluationDatasetSubset = {
  id: string
  name: string
  recordCount: number
}

export type McpEvaluationDataset = {
  id: string
  name: string
  /** All its records, those of its subsets included. */
  recordCount: number
  subsets: McpEvaluationDatasetSubset[]
}

export type McpEvaluationDatasetRecord = {
  id: string
  input: string
  expectedOutput: string
  /** The subset of the dataset the record belongs to: none for a record of the dataset alone. */
  subsetId: string | null
  /** Where its review stands: only a person changes it, in Evaluation. */
  status: EvaluationConversationDatasetRecordStatus
  /** Where it comes from: none for a record older than the origins. */
  origin: EvaluationConversationDatasetRecordOrigin | null
}

export type McpEvaluationRun = {
  id: string
  status: EvaluationConversationRunStatusDto
  agentId: string
  /** The agent version the run evaluates, pinned when the run was created. */
  agentRevision: number
  /** True for a run created on a draft, before runs were limited to published versions. */
  agentRevisionIsDraft: boolean
  datasetId: string
  /** The subset of the dataset the run asks alone: none when it asks the whole dataset. */
  subsetId: string | null
  judgeModel: AgentModel
  judgeInstructions: string | null
  /** The saved instructions the run gave its judge: none when they were never saved. */
  judgeInstructionId: string | null
  /** What a person or a client wrote about the run. */
  description: string | null
  summary: EvaluationConversationRunSummaryDto | null
  createdAt: string
  evalUrl: string | null
}

export type McpJudgeInstruction = {
  id: string
  content: string
  /** The name of who saved them, else their email: none once that person left the platform. */
  createdBy: string | null
  createdAt: string
}

export type McpEvaluationRunRecord = {
  id: string
  status: EvaluationConversationRunRecordStatusDto
  input: string
  expectedOutput: string
  output: string | null
  score: number | null
  errorDetails: string | null
}

export type McpPage<Item> = { items: Item[]; total: number; page: number; limit: number }

/**
 * What the platform MCP endpoint does with conversation evaluations on behalf of a person. The
 * checks are the ones the HTTP routes run on the project, restricted to the projects and
 * permissions of the grant. One grantable permission covers a family of tools: the dataset one
 * lets the client read, create and fill datasets, the run one lets it start runs and read their
 * results and those of the judge instruction tools, while the person must hold each RBAC
 * permission the tool uses.
 */
@Injectable()
export class McpEvaluationToolsService {
  constructor(
    private readonly configService: ConfigService,
    private readonly permissionService: PermissionService,
    private readonly projectRepository: ProjectRepository,
    private readonly agentSettingsService: AgentSettingsService,
    private readonly datasetsService: EvaluationConversationDatasetsService,
    private readonly runsService: EvaluationConversationRunsService,
    private readonly judgeInstructionsService: EvaluationJudgeInstructionsService,
    private readonly activitiesService: ActivitiesService,
    private readonly agentToolsService: McpAgentToolsService,
  ) {}

  async listDatasets(
    caller: McpCaller,
    projectId: string,
  ): Promise<McpResult<McpEvaluationDataset[]>> {
    const connectScope = await this.resolveScope(caller, projectId, MCP_DATASET_PERMISSION, [
      EVALUATION_CONVERSATION_DATASET_READ_PERMISSION,
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }

    const [datasets, recordCounts, subsetsByDatasetId] = await Promise.all([
      this.datasetsService.listDatasets({ connectScope }),
      this.datasetsService.countRecordsByDatasetId({ connectScope }),
      this.datasetsService.listSubsetsByDatasetId({ connectScope }),
    ])
    return {
      ok: true,
      value: datasets.map((dataset) => ({
        id: dataset.id,
        name: dataset.name,
        recordCount: recordCounts[dataset.id] ?? 0,
        subsets: (subsetsByDatasetId[dataset.id] ?? []).map(toMcpSubset),
      })),
    }
  }

  async createDataset(
    caller: McpCaller,
    input: { projectId: string; name: string },
  ): Promise<McpResult<McpEvaluationDataset>> {
    const connectScope = await this.resolveScope(caller, input.projectId, MCP_DATASET_PERMISSION, [
      EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }

    return this.withReadableErrors(async () => {
      const dataset = await this.datasetsService.createDataset({ connectScope, name: input.name })
      await this.trackActivity(caller, connectScope, "evaluationConversationDataset.create")
      return { id: dataset.id, name: dataset.name, recordCount: 0, subsets: [] }
    })
  }

  /** Creates a dataset under a new name with a copy of each record of another one: its runs stay. */
  async duplicateDataset(
    caller: McpCaller,
    input: { projectId: string; datasetId: string; name: string },
  ): Promise<McpResult<McpEvaluationDataset>> {
    const connectScope = await this.resolveScope(caller, input.projectId, MCP_DATASET_PERMISSION, [
      EVALUATION_CONVERSATION_DATASET_READ_PERMISSION,
      EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }
    const source = await this.findDataset(connectScope, input.datasetId)
    if (!source) return { ok: false, error: DATASET_NOT_FOUND_ERROR }

    return this.withReadableErrors(async () => {
      const copy = await this.datasetsService.duplicateDataset({
        connectScope,
        datasetId: source.id,
        name: input.name,
      })
      await this.trackActivity(caller, connectScope, "evaluationConversationDataset.duplicate")
      return this.toMcpDataset(connectScope, copy)
    })
  }

  async addDatasetRecords(
    caller: McpCaller,
    input: {
      projectId: string
      datasetId: string
      records: Array<{ input: string; expectedOutput: string }>
      /** The subset of the dataset the records go to: none leaves them in the dataset alone. */
      subsetId?: string
    },
  ): Promise<McpResult<McpEvaluationDataset>> {
    const connectScope = await this.resolveScope(caller, input.projectId, MCP_DATASET_PERMISSION, [
      EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }
    const dataset = await this.findDataset(connectScope, input.datasetId)
    if (!dataset) return { ok: false, error: DATASET_NOT_FOUND_ERROR }
    const subsetId = input.subsetId ?? null
    if (!(await this.isSubsetOfDataset(connectScope, dataset.id, subsetId))) {
      return { ok: false, error: SUBSET_NOT_FOUND_ERROR }
    }

    return this.withReadableErrors(async () => {
      await this.datasetsService.createRecords({
        connectScope,
        datasetId: dataset.id,
        origin: "mcp",
        records: input.records,
        subsetId,
      })
      await this.trackActivity(caller, connectScope, "evaluationConversationDataset.createRecords")
      return this.toMcpDataset(connectScope, dataset)
    })
  }

  /** Creates an empty subset of a dataset, which add_dataset_records fills. */
  async createDatasetSubset(
    caller: McpCaller,
    input: { projectId: string; datasetId: string; name: string },
  ): Promise<McpResult<McpEvaluationDatasetSubset>> {
    const connectScope = await this.resolveScope(caller, input.projectId, MCP_DATASET_PERMISSION, [
      EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }
    const dataset = await this.findDataset(connectScope, input.datasetId)
    if (!dataset) return { ok: false, error: DATASET_NOT_FOUND_ERROR }

    return this.withReadableErrors(async () => {
      const subset = await this.datasetsService.createSubset({
        connectScope,
        datasetId: dataset.id,
        name: input.name,
      })
      await this.trackActivity(caller, connectScope, "evaluationConversationDataset.createSubset")
      return { id: subset.id, name: subset.name, recordCount: 0 }
    })
  }

  async listDatasetRecords(
    caller: McpCaller,
    input: { projectId: string; datasetId: string; page: number; limit: number },
  ): Promise<McpResult<McpPage<McpEvaluationDatasetRecord>>> {
    const connectScope = await this.resolveScope(caller, input.projectId, MCP_DATASET_PERMISSION, [
      EVALUATION_CONVERSATION_DATASET_READ_PERMISSION,
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }
    if (!(await this.findDataset(connectScope, input.datasetId))) {
      return { ok: false, error: DATASET_NOT_FOUND_ERROR }
    }

    const { records, total } = await this.datasetsService.listDatasetRecordsPaginated({
      connectScope,
      datasetId: input.datasetId,
      page: input.page,
      limit: input.limit,
    })
    return {
      ok: true,
      value: {
        items: records.map((record) => ({
          id: record.id,
          input: record.input,
          expectedOutput: record.expectedOutput,
          subsetId: record.evaluationConversationDatasetSubsetId,
          status: record.status,
          origin: record.origin,
        })),
        total,
        page: input.page,
        limit: input.limit,
      },
    }
  }

  /**
   * Creates a run and starts it, like the Evaluation workspace's Run button. A run pins a
   * published version: a person publishes the draft in the studio before a client evaluates it.
   * A run can start from saved instructions for the judge: their text when `judgeInstructions` is
   * left out, else the given text, which is saved as other instructions when it differs.
   */
  async runEvaluation(
    caller: McpCaller,
    input: {
      projectId: string
      agentId: string
      datasetId: string
      /** A subset of the dataset, for a run that asks its records alone. */
      subsetId?: string
      agentRevision?: number
      judgeModel: AgentModel
      judgeInstructions?: string
      judgeInstructionId?: string
      description?: string
    },
  ): Promise<McpResult<McpEvaluationRun>> {
    const connectScope = await this.resolveScope(caller, input.projectId, MCP_RUN_PERMISSION, [
      EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION,
      EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION,
      ...(input.judgeInstructionId === undefined
        ? []
        : [EVALUATION_JUDGE_INSTRUCTION_READ_PERMISSION]),
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }

    const resolved = await this.resolveAgentSettings(caller, connectScope, input)
    if (!resolved.ok) return resolved
    const agentSettings = resolved.value
    if (!(await this.findDataset(connectScope, input.datasetId))) {
      return { ok: false, error: DATASET_NOT_FOUND_ERROR }
    }
    const subsetId = input.subsetId ?? null
    if (!(await this.isSubsetOfDataset(connectScope, input.datasetId, subsetId))) {
      return { ok: false, error: SUBSET_NOT_FOUND_ERROR }
    }
    if (subsetId !== null && (await this.isSubsetEmpty(connectScope, input.datasetId, subsetId))) {
      return { ok: false, error: EMPTY_SUBSET_ERROR }
    }
    const startedFrom =
      input.judgeInstructionId === undefined
        ? null
        : await this.findJudgeInstruction(connectScope, input.judgeInstructionId)
    if (startedFrom === undefined) return { ok: false, error: JUDGE_INSTRUCTION_NOT_FOUND_ERROR }
    // Blank instructions are none, as the run stores them.
    const judgeInstructions =
      input.judgeInstructions === undefined
        ? (startedFrom?.content ?? null)
        : input.judgeInstructions || null

    return this.withReadableErrors(async () => {
      await this.agentSettingsService.assertModelAvailable({
        connectScope,
        model: input.judgeModel,
      })
      const run = await this.runsService.createRun({
        connectScope,
        fields: {
          evaluationConversationDatasetId: input.datasetId,
          evaluationConversationDatasetSubsetId: subsetId,
          agentId: input.agentId,
          agentSettingsId: agentSettings.id,
          judgeModel: input.judgeModel,
          judgeInstructions,
          description: input.description ?? null,
        },
      })
      await this.trackActivity(caller, connectScope, "evaluationConversationRun.create")
      // Changed saved instructions are saved anew: the run points at what its judge gets.
      run.judgeInstructionId = await this.judgeInstructionsService.linkNewRun({
        connectScope,
        runId: run.id,
        startedFrom,
        content: run.judgeInstructions,
        userId: caller.userId,
      })
      await this.runsService.enqueueExecuteRun({
        evaluationConversationRun: run,
        connectScope,
        recordLimit: null,
      })
      await this.trackActivity(caller, connectScope, "evaluationConversationRun.execute")
      run.agentSettings = agentSettings
      return toMcpRun(this.configService, run, connectScope)
    })
  }

  async listRuns(
    caller: McpCaller,
    input: { projectId: string; agentId?: string; page: number; limit: number },
  ): Promise<McpResult<McpPage<McpEvaluationRun>>> {
    const connectScope = await this.resolveScope(caller, input.projectId, MCP_RUN_PERMISSION, [
      EVALUATION_CONVERSATION_RUN_READ_PERMISSION,
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }

    const { runs, total } = await this.runsService.listRunsPaginated({
      connectScope,
      agentId: input.agentId,
      page: input.page,
      limit: input.limit,
    })
    return {
      ok: true,
      value: {
        items: runs.map((run) => toMcpRun(this.configService, run, connectScope)),
        total,
        page: input.page,
        limit: input.limit,
      },
    }
  }

  async getRun(
    caller: McpCaller,
    input: { projectId: string; runId: string },
  ): Promise<McpResult<McpEvaluationRun>> {
    const connectScope = await this.resolveScope(caller, input.projectId, MCP_RUN_PERMISSION, [
      EVALUATION_CONVERSATION_RUN_READ_PERMISSION,
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }

    const run = await this.findRun(connectScope, input.runId)
    if (!run) return { ok: false, error: RUN_NOT_FOUND_ERROR }
    return { ok: true, value: toMcpRun(this.configService, run, connectScope) }
  }

  async listRunRecords(
    caller: McpCaller,
    input: { projectId: string; runId: string; page: number; limit: number },
  ): Promise<McpResult<McpPage<McpEvaluationRunRecord>>> {
    const connectScope = await this.resolveScope(caller, input.projectId, MCP_RUN_PERMISSION, [
      EVALUATION_CONVERSATION_RUN_READ_PERMISSION,
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }
    if (!(await this.findRun(connectScope, input.runId))) {
      return { ok: false, error: RUN_NOT_FOUND_ERROR }
    }

    const { records, total } = await this.runsService.getRunRecordsPaginated({
      connectScope,
      runId: input.runId,
      page: input.page,
      limit: input.limit,
    })
    return {
      ok: true,
      value: {
        items: records.map((record) => ({
          id: record.id,
          status: record.status,
          input: record.input,
          expectedOutput: record.expectedOutput,
          output: record.output,
          score: record.score,
          errorDetails: record.errorDetails,
        })),
        total,
        page: input.page,
        limit: input.limit,
      },
    }
  }

  /** Replaces the description of a run, like the Evaluation workspace does: empty clears it. */
  async updateRunDescription(
    caller: McpCaller,
    input: { projectId: string; runId: string; description: string },
  ): Promise<McpResult<McpEvaluationRun>> {
    const connectScope = await this.resolveScope(caller, input.projectId, MCP_RUN_PERMISSION, [
      EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION,
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }
    const run = await this.findRun(connectScope, input.runId)
    if (!run) return { ok: false, error: RUN_NOT_FOUND_ERROR }

    return this.withReadableErrors(async () => {
      const updated = await this.runsService.setRunDescription({
        connectScope,
        evaluationConversationRun: run,
        description: input.description,
      })
      await this.trackActivity(caller, connectScope, "evaluationConversationRun.update")
      return toMcpRun(updated, connectScope)
    })
  }

  /** The project's saved instructions for the judge, newest first. */
  async listJudgeInstructions(
    caller: McpCaller,
    projectId: string,
  ): Promise<McpResult<McpJudgeInstruction[]>> {
    const connectScope = await this.resolveScope(caller, projectId, MCP_RUN_PERMISSION, [
      EVALUATION_JUDGE_INSTRUCTION_READ_PERMISSION,
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }

    const instructions = await this.judgeInstructionsService.listInstructions(connectScope)
    return { ok: true, value: instructions.map(toMcpJudgeInstruction) }
  }

  /**
   * Saves the instructions a run gave its judge, like the Evaluation workspace's Save button, so
   * that other runs can start from them. The run then points at them.
   */
  async saveJudgeInstructions(
    caller: McpCaller,
    input: { projectId: string; runId: string },
  ): Promise<McpResult<McpJudgeInstruction>> {
    const connectScope = await this.resolveScope(caller, input.projectId, MCP_RUN_PERMISSION, [
      EVALUATION_JUDGE_INSTRUCTION_CREATE_PERMISSION,
    ])
    if (!connectScope) return { ok: false, error: EVALUATION_PROJECT_NOT_FOUND_ERROR }
    const run = await this.runsService.getRun({ connectScope, runId: input.runId })
    if (!run) return { ok: false, error: RUN_NOT_FOUND_ERROR }

    return this.withReadableErrors(async () => {
      const instruction = await this.judgeInstructionsService.saveRunInstructions({
        connectScope,
        run,
        userId: caller.userId,
      })
      await this.trackActivity(caller, connectScope, "evaluationJudgeInstruction.create")
      return toMcpJudgeInstruction(instruction)
    })
  }

  /**
   * The project's scope when the client was granted `grantedPermission` on it and the person
   * holds every permission the tool uses there now, or null.
   */
  private async resolveScope(
    caller: McpCaller,
    projectId: string,
    grantedPermission: string,
    heldPermissions: string[],
  ): Promise<RequiredConnectScope | null> {
    if (!caller.projectIds.includes(projectId)) return null
    if (!caller.permissions.includes(grantedPermission)) return null
    for (const permission of heldPermissions) {
      const held = await this.permissionService.has(caller.userId, permission, {
        type: "project",
        id: projectId,
      })
      if (!held) return null
    }
    const [project] = await this.projectRepository.findPickerProjectsByIds([projectId])
    return project ? { organizationId: project.organizationId, projectId } : null
  }

  /**
   * The settings the run pins: a given published revision, or the one in production. The
   * person must see the agent. A draft is never evaluated: a person who reads the agent's
   * settings is told so, and anyone else gets the same answer as for a missing version.
   */
  private async resolveAgentSettings(
    caller: McpCaller,
    connectScope: RequiredConnectScope,
    input: { agentId: string; agentRevision?: number },
  ): Promise<McpResult<AgentSettings>> {
    const notFound = { ok: false as const, error: EVALUATED_AGENT_NOT_FOUND_ERROR }
    const agent = { type: "agent" as const, id: input.agentId }
    if (!(await this.permissionService.has(caller.userId, AGENT_READ_PERMISSION, agent))) {
      return notFound
    }
    const { agentId, agentRevision } = input
    const settings =
      agentRevision === undefined
        ? await this.agentSettingsService.findProduction({ connectScope, agentId })
        : await this.agentSettingsService.get({ connectScope, agentId, revision: agentRevision })
    if (!settings || settings.isArchived) return notFound
    if (!settings.isDraft) return { ok: true, value: settings }
    return (await this.agentToolsService.canReadSettings(caller.userId, agentId))
      ? { ok: false, error: EVALUATED_VERSION_IS_DRAFT_ERROR }
      : notFound
  }

  private async findDataset(connectScope: RequiredConnectScope, datasetId: string) {
    try {
      return await this.runsService.getDataset({ id: datasetId, connectScope })
    } catch (error) {
      if (error instanceof NotFoundException) return null
      throw error
    }
  }

  /** Whether a subset is one of the dataset's: `null`, no subset, is. */
  private async isSubsetOfDataset(
    connectScope: RequiredConnectScope,
    datasetId: string,
    subsetId: string | null,
  ): Promise<boolean> {
    try {
      await this.datasetsService.assertSubsetOfDataset({ connectScope, datasetId, subsetId })
      return true
    } catch (error) {
      if (error instanceof NotFoundException) return false
      throw error
    }
  }

  /** Whether a subset of the dataset holds no record. */
  private async isSubsetEmpty(
    connectScope: RequiredConnectScope,
    datasetId: string,
    subsetId: string,
  ): Promise<boolean> {
    const subsets = await this.datasetsService.listSubsetsByDatasetId({
      connectScope,
      datasetIds: [datasetId],
    })
    const subset = subsets[datasetId]?.find((candidate) => candidate.subset.id === subsetId)
    return subset?.recordCount === 0
  }

  /** A dataset with how many records it holds, and its subsets. */
  private async toMcpDataset(
    connectScope: RequiredConnectScope,
    dataset: { id: string; name: string },
  ): Promise<McpEvaluationDataset> {
    const [recordCount, subsetsByDatasetId] = await Promise.all([
      this.datasetsService.countRecords({ connectScope, datasetId: dataset.id }),
      this.datasetsService.listSubsetsByDatasetId({ connectScope, datasetIds: [dataset.id] }),
    ])
    return {
      id: dataset.id,
      name: dataset.name,
      recordCount,
      subsets: (subsetsByDatasetId[dataset.id] ?? []).map(toMcpSubset),
    }
  }

  /** Saved instructions of the project, or undefined for an id of none of them. */
  private async findJudgeInstruction(
    connectScope: RequiredConnectScope,
    id: string,
  ): Promise<JudgeInstruction | undefined> {
    try {
      return await this.judgeInstructionsService.getInstruction(connectScope, id)
    } catch (error) {
      if (error instanceof NotFoundException) return undefined
      throw error
    }
  }

  /** The run with the agent version it pinned, which its answer shows. */
  private async findRun(
    connectScope: RequiredConnectScope,
    runId: string,
  ): Promise<EvaluationConversationRun | null> {
    const run = await this.runsService.getRun({ connectScope, runId })
    if (!run) return null
    run.agentSettings = await this.agentSettingsService.getById({
      connectScope,
      agentSettingsId: run.agentSettingsId,
    })
    return run
  }

  private async trackActivity(
    caller: McpCaller,
    connectScope: RequiredConnectScope,
    action: string,
  ): Promise<void> {
    await this.activitiesService.createActivity({
      action,
      userId: caller.userId,
      organizationId: connectScope.organizationId,
      projectId: connectScope.projectId,
      entityId: null,
      entityType: null,
    })
  }

  /** Business rules come back as HTTP exceptions with a readable message. */
  private async withReadableErrors<Value>(work: () => Promise<Value>): Promise<McpResult<Value>> {
    try {
      return { ok: true, value: await work() }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }
}

function toMcpRun(
  configService: ConfigService,
  run: EvaluationConversationRun,
  connectScope: RequiredConnectScope,
): McpEvaluationRun {
  return {
    id: run.id,
    status: run.status,
    agentId: run.agentId,
    agentRevision: run.agentSettings.revision,
    agentRevisionIsDraft: run.agentSettings.isDraft,
    datasetId: run.evaluationConversationDatasetId,
    subsetId: run.evaluationConversationDatasetSubsetId,
    judgeModel: run.judgeModel,
    judgeInstructions: run.judgeInstructions,
    judgeInstructionId: run.judgeInstructionId,
    description: run.description,
    summary: run.summary,
    createdAt: run.createdAt.toISOString(),
    evalUrl: buildEvalRunUrl(configService, {
      ...connectScope,
      datasetId: run.evaluationConversationDatasetId,
      runId: run.id,
    }),
  }
}

function toMcpSubset({
  subset,
  recordCount,
}: EvaluationConversationDatasetSubsetWithCount): McpEvaluationDatasetSubset {
  return { id: subset.id, name: subset.name, recordCount }
}

function toMcpJudgeInstruction(instruction: JudgeInstruction): McpJudgeInstruction {
  const author = instruction.createdByUser
  return {
    id: instruction.id,
    content: instruction.content,
    createdBy: author ? (author.name ?? author.email) : null,
    createdAt: instruction.createdAt.toISOString(),
  }
}

function buildEvalRunUrl(
  configService: ConfigService,
  {
    organizationId,
    projectId,
    datasetId,
    runId,
  }: {
    organizationId: string
    projectId: string
    datasetId: string
    runId: string
  },
): string | null {
  const appPublicUrl = getAppPublicUrl(configService)
  if (!appPublicUrl) return null
  return `${appPublicUrl}/eval/o/${organizationId}/p/${projectId}/conversation/${datasetId}/runs/${runId}`
}
