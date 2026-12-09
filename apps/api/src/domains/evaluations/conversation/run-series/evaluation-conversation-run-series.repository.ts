import { Injectable } from "@nestjs/common"
import { type FindOptionsSelect, IsNull, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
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
  | "evaluationConversationDatasetSubset"
  | "createdBy"
  | "judgeInstruction"
>

/** A series as a list gives it: without the records it fixed, which may be many. */
export type ListedEvaluationConversationRunSeries = Omit<
  EvaluationConversationRunSeries,
  "datasetRecordIds"
>

const LISTED_SERIES_COLUMNS = {
  id: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  organizationId: true,
  projectId: true,
  evaluationConversationDatasetId: true,
  evaluationConversationDatasetSubsetId: true,
  agentId: true,
  agentSettingsId: true,
  repetitions: true,
  recordLimit: true,
  judgeModel: true,
  judgeInstructions: true,
  judgeInstructionId: true,
  description: true,
  createdById: true,
  agentSettings: true,
  runs: true,
} satisfies FindOptionsSelect<EvaluationConversationRunSeries>

@Injectable()
export class EvaluationConversationRunSeriesRepository {
  constructor(private readonly transactionService: TransactionService) {}

  createSeries(
    connectScope: RequiredConnectScope,
    fields: CreateEvaluationConversationRunSeriesFields,
  ): Promise<EvaluationConversationRunSeries> {
    return this.connectRepo().createAndSave(connectScope, fields)
  }

  /**
   * One series of the scope with its settings and its runs in position order, or null when it is
   * not there.
   */
  findOneWithRuns(
    connectScope: RequiredConnectScope,
    seriesId: string,
  ): Promise<EvaluationConversationRunSeries | null> {
    return this.connectRepo()
      .find(connectScope, {
        where: { id: seriesId },
        relations: { agentSettings: true, runs: true },
        order: { runs: { seriesPosition: "ASC" } },
        take: 1,
      })
      .then((seriesList) => seriesList[0] ?? null)
  }

  /**
   * Every series of the scope with its runs in position order, the newest series first, without
   * the records each one fixed.
   */
  listWithRuns(
    connectScope: RequiredConnectScope,
  ): Promise<ListedEvaluationConversationRunSeries[]> {
    return this.connectRepo().find(connectScope, {
      select: LISTED_SERIES_COLUMNS,
      relations: { agentSettings: true, runs: true },
      order: { createdAt: "DESC", id: "DESC", runs: { seriesPosition: "ASC" } },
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

  /**
   * Deletes the row of a series for good. Its runs are deleted first, with their records and
   * jobs, by the service. False when no series of the scope has that id.
   */
  deleteOne(connectScope: RequiredConnectScope, seriesId: string): Promise<boolean> {
    return this.connectRepo().deleteOneById({ connectScope, id: seriesId, softDelete: false })
  }

  private connectRepo(): ConnectRepository<EvaluationConversationRunSeries> {
    return new ConnectRepository(this.repo(), "evaluationConversationRunSeries")
  }

  private repo(): Repository<EvaluationConversationRunSeries> {
    return this.transactionService.getManager().getRepository(EvaluationConversationRunSeries)
  }
}
