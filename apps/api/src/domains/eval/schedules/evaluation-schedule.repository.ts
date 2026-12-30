import { Injectable } from "@nestjs/common"
import { IsNull, LessThanOrEqual } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationSchedule } from "./evaluation-schedule.entity"

@Injectable()
export class EvaluationScheduleRepository {
  constructor(private readonly transaction: TransactionService) {}
  private repo() {
    return this.transaction.getManager().getRepository(EvaluationSchedule)
  }

  private scoped() {
    return new ConnectRepository(this.repo(), "schedule")
  }

  create(
    connectScope: RequiredConnectScope,
    fields: Pick<EvaluationSchedule, "configuration" | "agentId" | "createdById" | "nextRunAt">,
  ) {
    const { configuration } = fields
    return this.scoped().createAndSave(connectScope, {
      ...fields,
      // Deleting the dataset or the selected subset also removes its schedules.
      conversationDatasetId: configuration.kind === "conversation" ? configuration.datasetId : null,
      subsetId: configuration.kind === "conversation" ? (configuration.subsetId ?? null) : null,
      extractionDatasetId:
        configuration.kind === "extraction" ? configuration.evaluationExtractionDatasetId : null,
      lastRunAt: null,
      lastRevision: null,
      status: "waiting",
      pendingDispatch: null,
      lastAgentSettingsId: null,
    })
  }

  list(connectScope: RequiredConnectScope, kind: string) {
    return this.scoped()
      .newQueryBuilderWithConnectScope(connectScope)
      .andWhere("schedule.configuration ->> 'kind' = :kind", { kind })
      .orderBy("schedule.next_run_at", "ASC")
      .getMany()
  }

  /** Serialize deletion and finalization with the scheduler's delivery checkpoints. */
  lock(connectScope: RequiredConnectScope, id: string) {
    return this.scoped()
      .newQueryBuilderWithConnectScope(connectScope)
      .andWhere("schedule.id = :id", { id })
      .setLock("pessimistic_write")
      .getOne()
  }

  remove(connectScope: RequiredConnectScope, id: string) {
    return this.scoped().deleteOneById({ connectScope, id, softDelete: false })
  }

  /** The caller holds the schedule lock while preparing the first runs. */
  async rememberJudgeInstruction(
    connectScope: RequiredConnectScope,
    id: string,
    configuration: Extract<EvaluationSchedule["configuration"], { kind: "conversation" }>,
  ) {
    await this.scoped().updateManyBy({ connectScope, where: { id }, fields: { configuration } })
  }

  due(now: Date) {
    return this.repo().find({
      where: { nextRunAt: LessThanOrEqual(now) },
      order: { nextRunAt: "ASC" },
      take: 100,
    })
  }

  /** Compare-and-swap on the due time. A claimant whose lease expired cannot
   * overwrite a later claimant's checkpoint or advance the next occurrence. */
  async advance(
    { id, organizationId, projectId }: EvaluationSchedule,
    expected: Date,
    fields: Partial<
      Pick<
        EvaluationSchedule,
        | "nextRunAt"
        | "status"
        | "pendingDispatch"
        | "lastAgentSettingsId"
        | "lastRevision"
        | "lastRunAt"
      >
    >,
  ) {
    const result = await this.repo().update(
      { id, organizationId, projectId, nextRunAt: expected, deletedAt: IsNull() },
      fields,
    )
    return result.affected === 1
  }
}
