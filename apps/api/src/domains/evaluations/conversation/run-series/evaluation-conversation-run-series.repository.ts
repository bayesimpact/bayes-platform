import { Injectable } from "@nestjs/common"
import { IsNull, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationConversationRun } from "../runs/evaluation-conversation-run.entity"
import { EvaluationConversationRunSeries } from "./evaluation-conversation-run-series.entity"

export type CreateEvaluationConversationRunSeriesFields = Omit<
  EvaluationConversationRunSeries,
  | "id"
  | "organizationId"
  | "projectId"
  | "createdAt"
  | "updatedAt"
  | "deletedAt"
  | "runs"
  | "agent"
  | "agentSettings"
  | "evaluationConversationDataset"
  | "createdBy"
  | "judgeInstruction"
>

@Injectable()
export class EvaluationConversationRunSeriesRepository {
  constructor(private readonly transactionService: TransactionService) {}

  createSeries(
    connectScope: RequiredConnectScope,
    fields: CreateEvaluationConversationRunSeriesFields,
  ): Promise<EvaluationConversationRunSeries> {
    return this.connectRepo().createAndSave(connectScope, fields)
  }

  /** One series of the scope with its settings and its runs, or null when it is not there. */
  findOneWithRuns(
    connectScope: RequiredConnectScope,
    seriesId: string,
  ): Promise<EvaluationConversationRunSeries | null> {
    return this.connectRepo()
      .find(connectScope, {
        where: { id: seriesId },
        relations: { agentSettings: true, runs: true },
        take: 1,
      })
      .then((seriesList) => seriesList[0] ?? null)
  }

  /** Every series of the scope with its runs, the newest first. */
  listWithRuns(connectScope: RequiredConnectScope): Promise<EvaluationConversationRunSeries[]> {
    return this.connectRepo().find(connectScope, {
      relations: { agentSettings: true, runs: true },
      order: { createdAt: "DESC", id: "DESC" },
    })
  }

  /** Points a series at the saved instructions its judge got. */
  async setJudgeInstruction(
    connectScope: RequiredConnectScope,
    seriesId: string,
    judgeInstructionId: string,
  ): Promise<void> {
    await this.connectRepo().updateManyBy({
      connectScope,
      where: { id: seriesId },
      fields: { judgeInstructionId },
    })
  }

  /**
   * Writes what a person said about a series: `null` clears it. False when no series of the
   * scope has that id, a deleted one included. The time of change stays as it was.
   */
  async setDescription(
    connectScope: RequiredConnectScope,
    seriesId: string,
    description: string | null,
  ): Promise<boolean> {
    const updatedCount = await this.connectRepo().updateManyBy({
      connectScope,
      where: { id: seriesId, deletedAt: IsNull() },
      // Set to itself, so that the update does not set it to now.
      fields: { description, updatedAt: () => '"updated_at"' },
    })
    return updatedCount > 0
  }

  /** Deletes a series and its runs. False when no series of the scope has that id. */
  async deleteOne(connectScope: RequiredConnectScope, seriesId: string): Promise<boolean> {
    const isDeleted = await this.connectRepo().deleteOneById({ connectScope, id: seriesId })
    if (isDeleted) {
      await new ConnectRepository(
        this.transactionService.getManager().getRepository(EvaluationConversationRun),
        "evaluationConversationRun",
      ).deleteManyBy({ connectScope, where: { seriesId } })
    }
    return isDeleted
  }

  private connectRepo(): ConnectRepository<EvaluationConversationRunSeries> {
    return new ConnectRepository(this.repo(), "evaluationConversationRunSeries")
  }

  private repo(): Repository<EvaluationConversationRunSeries> {
    return this.transactionService.getManager().getRepository(EvaluationConversationRunSeries)
  }
}
