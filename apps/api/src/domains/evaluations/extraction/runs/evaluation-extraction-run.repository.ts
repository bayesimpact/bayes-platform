import { Injectable } from "@nestjs/common"
import { In, IsNull, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationExtractionRun } from "./evaluation-extraction-run.entity"

export type CreateEvaluationExtractionRunOfSeriesFields = Pick<
  EvaluationExtractionRun,
  "evaluationExtractionDatasetId" | "agentId" | "agentSettingsId" | "keyMapping"
>

/** The runs' writes that go through a custom repository (ADR 0020). */
@Injectable()
export class EvaluationExtractionRunRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /** A cancelled or deleted run cannot count towards a scheduled launch. */
  async hasDispatchRuns(connectScope: RequiredConnectScope, ids: string[]) {
    const runs = await this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .select("evaluationExtractionRun.id")
      .andWhere("evaluationExtractionRun.id IN (:...ids)", { ids })
      .andWhere("evaluationExtractionRun.status != :cancelled", { cancelled: "cancelled" })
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
    fields: CreateEvaluationExtractionRunOfSeriesFields,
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
    fields: CreateEvaluationExtractionRunOfSeriesFields,
    seriesId: string,
    repetitions: number,
  ): Promise<EvaluationExtractionRun[]> {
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

  private connectRepo(): ConnectRepository<EvaluationExtractionRun> {
    return new ConnectRepository(this.repo(), "evaluationExtractionRun")
  }

  private repo(): Repository<EvaluationExtractionRun> {
    return this.transactionService.getManager().getRepository(EvaluationExtractionRun)
  }
}
