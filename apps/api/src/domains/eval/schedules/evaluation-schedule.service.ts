import {
  EVAL_REPEATED_RUNS_FEATURE_FLAG,
  EVAL_SCHEDULED_RUNS_FEATURE_FLAG,
  type EvaluationScheduleInputDto,
} from "@bayes-platform/eval-contracts"
import {
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  UnprocessableEntityException,
} from "@nestjs/common"
import { parseExpression } from "cron-parser"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
// biome-ignore lint/style/useImportType: NestJS DI
import { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"
// biome-ignore lint/style/useImportType: NestJS DI
import { EvaluationJudgeInstructionsService } from "@/domains/evaluations/conversation/judge-instructions/evaluation-judge-instructions.service"
// biome-ignore lint/style/useImportType: NestJS DI
import { EvaluationConversationRunSeriesService } from "@/domains/evaluations/conversation/run-series/evaluation-conversation-run-series.service"
// biome-ignore lint/style/useImportType: NestJS DI
import { EvaluationConversationRunRepository } from "@/domains/evaluations/conversation/runs/evaluation-conversation-run.repository"
// biome-ignore lint/style/useImportType: NestJS DI
import { EvaluationConversationRunsService } from "@/domains/evaluations/conversation/runs/evaluation-conversation-runs.service"
// biome-ignore lint/style/useImportType: NestJS DI
import { EvaluationExtractionRunSeriesService } from "@/domains/evaluations/extraction/run-series/evaluation-extraction-run-series.service"
// biome-ignore lint/style/useImportType: NestJS DI
import { EvaluationExtractionRunRepository } from "@/domains/evaluations/extraction/runs/evaluation-extraction-run.repository"
// biome-ignore lint/style/useImportType: NestJS DI
import { EvaluationExtractionRunsService } from "@/domains/evaluations/extraction/runs/evaluation-extraction-runs.service"
// biome-ignore lint/style/useImportType: NestJS DI
import { ProjectsService } from "@/domains/projects/projects.service"
// biome-ignore lint/style/useImportType: NestJS DI
import { PermissionService } from "@/domains/rbac/permission.service"
import {
  EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_CREATE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_UPDATE_PERMISSION,
} from "@/domains/rbac/rbac.constants"
import { resolveConversationRunStart } from "../evaluations/conversation/runs/run-agent-version"

import type { EvaluationSchedule, PendingDispatch } from "./evaluation-schedule.entity"
// biome-ignore lint/style/useImportType: NestJS DI
import { EvaluationScheduleRepository } from "./evaluation-schedule.repository"

const RETRY_DELAY_MS = 60_000
type ExtractionInput = Extract<EvaluationScheduleInputDto, { kind: "extraction" }>

export function nextOccurrence(
  { weekday, time, timeZone }: Pick<EvaluationScheduleInputDto, "weekday" | "time" | "timeZone">,
  now: Date,
) {
  const [hour, minute] = time.split(":")
  return parseExpression(`${minute} ${hour} * * ${weekday}`, { tz: timeZone, currentDate: now })
    .next()
    .toDate()
}

@Injectable()
export class EvaluationScheduleService implements OnApplicationBootstrap, OnModuleDestroy {
  constructor(
    private readonly transaction: TransactionService,
    private readonly schedules: EvaluationScheduleRepository,
    private readonly projects: ProjectsService,
    private readonly permissions: PermissionService,
    private readonly settings: AgentSettingsService,
    private readonly instructions: EvaluationJudgeInstructionsService,
    private readonly conversationRunRepository: EvaluationConversationRunRepository,
    private readonly conversationRuns: EvaluationConversationRunsService,
    private readonly conversationSeries: EvaluationConversationRunSeriesService,
    private readonly extractionRunRepository: EvaluationExtractionRunRepository,
    private readonly extractionRuns: EvaluationExtractionRunsService,
    private readonly extractionSeries: EvaluationExtractionRunSeriesService,
  ) {}

  private readonly logger = new Logger(EvaluationScheduleService.name)
  private timer?: NodeJS.Timeout
  private busy = false

  onApplicationBootstrap() {
    if (process.env.NODE_ENV === "test") return
    this.timer = setInterval(() => {
      if (this.busy) return
      this.busy = true
      void this.runDue(new Date())
        .catch((error: unknown) => this.logger.error("Could not read evaluation schedules", error))
        .finally(() => {
          this.busy = false
        })
    }, 15000)
    this.timer.unref()
  }

  onModuleDestroy() {
    clearInterval(this.timer)
  }

  private async enabled(connectScope: RequiredConnectScope, repetitions = 1) {
    return (
      (await this.projects.hasFeature({
        connectScope,
        feature: EVAL_SCHEDULED_RUNS_FEATURE_FLAG,
      })) &&
      (repetitions === 1 ||
        (await this.projects.hasFeature({
          connectScope,
          feature: EVAL_REPEATED_RUNS_FEATURE_FLAG,
        })))
    )
  }

  async list(scope: RequiredConnectScope, kind: EvaluationScheduleInputDto["kind"]) {
    if (!(await this.enabled(scope))) throw new ForbiddenException()
    return this.schedules.list(scope, kind)
  }

  async remove(scope: RequiredConnectScope, id: string, kind: EvaluationScheduleInputDto["kind"]) {
    if (!(await this.enabled(scope))) throw new ForbiddenException()
    await this.transaction.run(async () => {
      const schedule = await this.schedules.lock(scope, id)
      if (schedule?.configuration.kind !== kind) throw new NotFoundException()
      if (schedule.pendingDispatch) await this.cancelUnsent(scope, kind, schedule.pendingDispatch)
      if (!(await this.schedules.remove(scope, id))) throw new NotFoundException()
    })
  }

  private runsFor(kind: EvaluationScheduleInputDto["kind"]) {
    return kind === "conversation" ? this.conversationRunRepository : this.extractionRunRepository
  }

  private cancelUnsent(
    scope: RequiredConnectScope,
    kind: EvaluationScheduleInputDto["kind"],
    pending: PendingDispatch,
  ) {
    return this.runsFor(kind).cancelPending(scope, pending.runIds.slice(pending.sent))
  }

  /** Abandon the broken occurrence without consuming the production revision. */
  private async abandon(
    schedule: EvaluationSchedule,
    scope: RequiredConnectScope,
    pending: PendingDispatch,
    leaseUntil: Date,
    next: Date,
  ) {
    await this.cancelUnsent(scope, schedule.configuration.kind, pending)
    await this.schedules.advance(schedule, leaseUntil, {
      nextRunAt: next,
      status: "failed",
      pendingDispatch: null,
    })
  }

  private async allowed(
    connectScope: RequiredConnectScope,
    userId: string,
    input: EvaluationScheduleInputDto,
  ) {
    const conversation = input.kind === "conversation"
    const project = { type: "project" as const, id: connectScope.projectId }
    return (
      (await this.enabled(connectScope, input.repetitions)) &&
      (await this.permissions.has(
        userId,
        conversation
          ? EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION
          : EVALUATION_EXTRACTION_RUN_CREATE_PERMISSION,
        project,
      )) &&
      (input.repetitions > 1 ||
        (await this.permissions.has(
          userId,
          conversation
            ? EVALUATION_CONVERSATION_RUN_UPDATE_PERMISSION
            : EVALUATION_EXTRACTION_RUN_UPDATE_PERMISSION,
          project,
        )))
    )
  }

  async create(
    connectScope: RequiredConnectScope,
    userId: string,
    configuration: EvaluationScheduleInputDto,
  ) {
    if (!(await this.allowed(connectScope, userId, configuration))) throw new ForbiddenException()
    const { agentId } = configuration
    if (configuration.kind === "conversation") {
      const { fields } = await this.conversationStart(connectScope, configuration)
      await this.conversationRuns.validateRunFields({ connectScope, fields })
    } else {
      const settings = await this.settings.getProduction({ connectScope, agentId })
      if (!(await this.mappingMatches(connectScope, configuration, settings.outputJsonSchema))) {
        throw new UnprocessableEntityException(
          "The mapping does not match the production fields and dataset",
        )
      }
      await this.extractionRuns.validateRunFields({ connectScope, fields: configuration })
    }
    return this.schedules.create(connectScope, {
      createdById: userId,
      agentId,
      configuration,
      nextRunAt: nextOccurrence(configuration, new Date()),
    })
  }

  private async conversationStart(
    connectScope: RequiredConnectScope,
    payload: Extract<EvaluationScheduleInputDto, { kind: "conversation" }>,
  ) {
    const { agentSettings, judgeModel, startedFrom } = await resolveConversationRunStart({
      connectScope,
      payload,
      agentSettingsService: this.settings,
      judgeInstructionsService: this.instructions,
    })
    return {
      revision: agentSettings.revision,
      startedFrom,
      fields: {
        evaluationConversationDatasetId: payload.datasetId,
        evaluationConversationDatasetSubsetId: payload.subsetId ?? null,
        agentId: payload.agentId,
        agentSettingsId: agentSettings.id,
        judgeModel,
        judgeInstructions: payload.judgeInstructions,
        description: payload.description ?? null,
      },
    }
  }

  private async mappingMatches(
    connectScope: RequiredConnectScope,
    input: ExtractionInput,
    schema: Record<string, unknown> | null,
  ) {
    const properties = schema?.properties
    if (!properties || typeof properties !== "object" || Array.isArray(properties)) return false
    const keys = new Set(input.keyMapping.map((entry) => entry.agentOutputKey))
    const expected = Object.keys(properties)
    if (
      keys.size !== input.keyMapping.length ||
      keys.size !== expected.length ||
      !expected.every((key) => keys.has(key))
    )
      return false
    const dataset = await this.extractionRuns.getDataset({
      connectScope,
      id: input.evaluationExtractionDatasetId,
    })
    const targets = new Set(
      Object.values(dataset.schemaMapping)
        .filter((column) => column.role === "target")
        .map((column) => column.id),
    )
    return input.keyMapping.every(
      (entry) => entry.mode === "fyi" || targets.has(entry.datasetColumnId),
    )
  }

  private async prepare(
    schedule: EvaluationSchedule,
    connectScope: RequiredConnectScope,
  ): Promise<PendingDispatch | "unchanged" | "empty" | "incompatible"> {
    const { configuration: input, createdById: userId, lastAgentSettingsId } = schedule
    const { agentId, recordLimit, repetitions } = input
    const scheduledAt = schedule.nextRunAt.getTime()
    if (input.kind === "conversation") {
      const { fields, revision, startedFrom } = await this.conversationStart(connectScope, input)
      if (fields.agentSettingsId === lastAgentSettingsId) return "unchanged"
      const prepared = await this.conversationSeries.prepareRuns({
        connectScope,
        userId,
        fields: { ...fields, startedFrom, repetitions, recordLimit },
      })
      if (!prepared) return "empty"
      // Edited instructions are saved once on first use. Later releases reuse that copy.
      if (prepared.judgeInstructionId && prepared.judgeInstructionId !== input.judgeInstructionId) {
        await this.schedules.rememberJudgeInstruction(connectScope, schedule.id, {
          ...input,
          judgeInstructionId: prepared.judgeInstructionId,
        })
      }
      return {
        scheduledAt,
        settingsId: fields.agentSettingsId,
        revision,
        runIds: prepared.runs.map((run) => run.id),
        datasetRecordIds: prepared.datasetRecordIds,
        sent: 0,
      }
    }
    const settings = await this.settings.getProduction({ connectScope, agentId })
    if (settings.id === lastAgentSettingsId) return "unchanged"
    if (!(await this.mappingMatches(connectScope, input, settings.outputJsonSchema)))
      return "incompatible"
    const prepared = await this.extractionSeries.prepareRuns({
      connectScope,
      userId,
      fields: {
        agentId,
        agentSettingsId: settings.id,
        evaluationExtractionDatasetId: input.evaluationExtractionDatasetId,
        keyMapping: input.keyMapping,
        description: null,
        repetitions,
        recordLimit,
      },
    })
    if (!prepared) return "empty"
    return {
      scheduledAt,
      settingsId: settings.id,
      revision: settings.revision,
      runIds: prepared.runs.map((run) => run.id),
      datasetRecordIds: prepared.datasetRecordIds,
      sent: 0,
    }
  }

  async runDue(now: Date) {
    for (const schedule of await this.schedules.due(now)) {
      try {
        await this.processOccurrence(schedule, now)
      } catch (error) {
        this.logger.error(`Could not start evaluation schedule ${schedule.id}`, error)
      }
    }
  }

  private async processOccurrence(schedule: EvaluationSchedule, now: Date) {
    const { organizationId, projectId, createdById: userId, configuration } = schedule
    const connectScope = { organizationId, projectId, userId }
    const leaseUntil = new Date(now.getTime() + RETRY_DELAY_MS)
    const next = nextOccurrence(configuration, now)
    // Commit run creation and delivery state together, before Redis can see a job.
    // A crash rolls back both or leaves a resumable dispatch after the lease.
    const pending = await this.transaction
      .run(async () => {
        if (
          !(await this.schedules.advance(schedule, schedule.nextRunAt, { nextRunAt: leaseUntil }))
        )
          return
        const result = (await this.allowed(connectScope, userId, configuration))
          ? (schedule.pendingDispatch ?? (await this.prepare(schedule, connectScope)))
          : "disabled"
        if (typeof result === "string") {
          await this.schedules.advance(schedule, leaseUntil, { nextRunAt: next, status: result })
          return
        }
        // Include previously acknowledged jobs: a series may have been deleted during backoff.
        if (
          schedule.pendingDispatch &&
          !(await this.runsFor(configuration.kind).hasDispatchRuns(connectScope, result.runIds))
        ) {
          await this.abandon(schedule, connectScope, result, leaseUntil, next)
          return
        }
        await this.schedules.advance(schedule, leaseUntil, {
          pendingDispatch: result,
          status: "dispatching",
        })
        return result
      })
      .catch(async (error: unknown) => {
        // Validation errors need user intervention. Transient failures retry promptly.
        const permanent =
          error instanceof HttpException &&
          error.getStatus() >= 400 &&
          error.getStatus() < 500 &&
          error.getStatus() !== 429
        await this.schedules.advance(schedule, schedule.nextRunAt, {
          status: permanent ? "failed" : "retrying",
          nextRunAt: permanent ? next : leaseUntil,
        })
        throw error
      })
    if (!pending) return
    try {
      // The queue uses execute-run-<runId>. If the acknowledgement was lost,
      // replaying the same ID is safe even if the worker has already started.
      for (const runId of pending.runIds.slice(pending.sent)) {
        const datasetRecordIds = pending.datasetRecordIds
        if (configuration.kind === "conversation") {
          const run = await this.conversationRuns.getRun({ connectScope, runId })
          if (!run || run.status === "cancelled") break
          if (run.status === "pending")
            await this.conversationRuns.enqueueExecuteRun({
              connectScope,
              evaluationConversationRun: run,
              datasetRecordIds,
            })
        } else {
          const run = await this.extractionRuns.getRun({ connectScope, runId })
          if (!run || run.status === "cancelled") break
          if (run.status === "pending")
            await this.extractionRuns.enqueueExecuteRun({
              connectScope,
              evaluationExtractionRun: run,
              datasetRecordIds,
            })
        }
        pending.sent++
        if (!(await this.schedules.advance(schedule, leaseUntil, { pendingDispatch: pending })))
          return
      }
      await this.transaction.run(async () => {
        const current = await this.schedules.lock(connectScope, schedule.id)
        if (current?.nextRunAt.getTime() !== leaseUntil.getTime()) return
        // A cancellation or deletion can also race the last enqueue.
        if (
          pending.sent !== pending.runIds.length ||
          !(await this.runsFor(configuration.kind).hasDispatchRuns(connectScope, pending.runIds))
        ) {
          await this.abandon(schedule, connectScope, pending, leaseUntil, next)
          return
        }
        await this.schedules.advance(schedule, leaseUntil, {
          nextRunAt: next,
          status: "launched",
          pendingDispatch: null,
          lastAgentSettingsId: pending.settingsId,
          lastRevision: pending.revision,
          lastRunAt: now,
        })
      })
    } catch (error) {
      await this.schedules.advance(schedule, leaseUntil, { status: "retrying" })
      throw error
    }
  }
}
