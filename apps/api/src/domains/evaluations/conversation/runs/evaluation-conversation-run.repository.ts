import { Injectable } from "@nestjs/common"
import { In, IsNull, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationConversationRun } from "./evaluation-conversation-run.entity"

export type CreateEvaluationConversationRunOfSeriesFields = Pick<
  EvaluationConversationRun,
  | "evaluationConversationDatasetId"
  | "evaluationConversationDatasetSubsetId"
  | "agentId"
  | "agentSettingsId"
  | "judgeModel"
  | "judgeInstructions"
  | "judgeInstructionId"
>

/**
 * The runs' writes that go through a custom repository (ADR 0020). The rest of the runs'
 * persistence is still in `EvaluationConversationRunsService`.
 */
@Injectable()
export class EvaluationConversationRunRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /** A cancelled or deleted run cannot count towards a scheduled launch. */
  async hasDispatchRuns(connectScope: RequiredConnectScope, ids: string[]) {
    const runs = await this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .select("evaluationConversationRun.id")
      .andWhere("evaluationConversationRun.id IN (:...ids)", { ids })
      .andWhere("evaluationConversationRun.status != :cancelled", { cancelled: "cancelled" })
      .setLock("pessimistic_read")
      .getMany()
    return runs.length === ids.length
  }

  /** A worker may have started a job whose acknowledgement was lost. */
  async cancelPending(connectScope: RequiredConnectScope, ids: string[]) {
    if (!ids.length) return
    await this.connectRepo().updateManyBy({
      connectScope,
      where: { id: In(ids), status: "pending", deletedAt: IsNull() },
      fields: { status: "cancelled" },
    })
  }

  /** A standalone run inside the schedule's transaction. */
  createPending(
    connectScope: RequiredConnectScope,
    fields: CreateEvaluationConversationRunOfSeriesFields &
      Pick<EvaluationConversationRun, "description">,
  ) {
    return this.connectRepo().createAndSave(connectScope, {
      ...fields,
      status: "pending",
      summary: null,
    })
  }

  /** Creates the pending runs of a series, at the positions 1 to `repetitions`. */
  createRunsOfSeries(
    connectScope: RequiredConnectScope,
    fields: CreateEvaluationConversationRunOfSeriesFields,
    seriesId: string,
    repetitions: number,
  ): Promise<EvaluationConversationRun[]> {
    return this.connectRepo().createAndSaveMany({
      connectScope,
      entities: Array.from({ length: repetitions }, (_, index) => ({
        ...fields,
        status: "pending" as const,
        summary: null,
        seriesId,
        seriesPosition: index + 1,
      })),
    })
  }

  /** Points a run at the saved instructions its judge got. */
  async setJudgeInstruction(
    connectScope: RequiredConnectScope,
    runId: string,
    judgeInstructionId: string,
  ): Promise<void> {
    await this.connectRepo().updateManyBy({
      connectScope,
      where: { id: runId },
      fields: { judgeInstructionId },
    })
  }

  /**
   * Writes what a person said about a run: `null` clears it. False when no run of the scope has
   * that id, a deleted one included. The time of change stays as it was: a note about a run does
   * not change the run, and the page of a finished run shows how long it took from that time.
   */
  async setDescription(
    connectScope: RequiredConnectScope,
    runId: string,
    description: string | null,
  ): Promise<boolean> {
    const updatedCount = await this.connectRepo().updateManyBy({
      connectScope,
      where: { id: runId, deletedAt: IsNull() },
      // Set to itself, so that the update does not set it to now.
      fields: { description, updatedAt: () => '"updated_at"' },
    })
    return updatedCount > 0
  }

  /** The ids of the runs that asked one subset of a dataset. */
  async findIdsOfSubset(connectScope: RequiredConnectScope, subsetId: string): Promise<string[]> {
    const runs = await this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .select("evaluationConversationRun.id")
      .andWhere("evaluationConversationRun.evaluationConversationDatasetSubsetId = :subsetId", {
        subsetId,
      })
      .getMany()
    return runs.map((run) => run.id)
  }

  private connectRepo(): ConnectRepository<EvaluationConversationRun> {
    return new ConnectRepository(this.repo(), "evaluationConversationRun")
  }

  private repo(): Repository<EvaluationConversationRun> {
    return this.transactionService.getManager().getRepository(EvaluationConversationRun)
  }
}
