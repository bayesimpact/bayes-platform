import { Injectable } from "@nestjs/common"
import { QueryFailedError, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationConversationDatasetSubset } from "./evaluation-conversation-dataset-subset.entity"

const ALIAS = "evaluationConversationDatasetSubset"

/** The column through which a record or a run points at its subset. */
const SUBSET_COLUMN = "evaluation_conversation_dataset_subset_id"

/**
 * Whether a write failed because the subset it names was deleted meanwhile: the foreign key of a
 * record or of a run refused it.
 */
export function isSubsetForeignKeyViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false
  const driverError: unknown = error.driverError
  if (typeof driverError !== "object" || driverError === null) return false
  const code = "code" in driverError ? driverError.code : undefined
  const detail = "detail" in driverError ? driverError.detail : undefined
  return code === "23503" && typeof detail === "string" && detail.includes(SUBSET_COLUMN)
}

/** The subsets of the conversation datasets of a project. */
@Injectable()
export class EvaluationConversationDatasetSubsetRepository {
  constructor(private readonly transactionService: TransactionService) {}

  createSubset(
    connectScope: RequiredConnectScope,
    fields: { datasetId: string; name: string },
  ): Promise<EvaluationConversationDatasetSubset> {
    return this.connectRepo().createAndSave(connectScope, {
      evaluationConversationDatasetId: fields.datasetId,
      name: fields.name,
    })
  }

  /**
   * Creates several subsets of one dataset at once, in the order of the names: each one is created
   * a millisecond after the one before, so they list in that order.
   */
  createSubsets(
    connectScope: RequiredConnectScope,
    { datasetId, names }: { datasetId: string; names: string[] },
  ): Promise<EvaluationConversationDatasetSubset[]> {
    const now = Date.now()
    return this.connectRepo().createAndSaveMany({
      connectScope,
      entities: names.map((name, index) => ({
        evaluationConversationDatasetId: datasetId,
        name,
        createdAt: new Date(now + index),
      })),
    })
  }

  /** A subset of one dataset of the project: none when it belongs to another dataset. */
  findOneOfDataset(
    connectScope: RequiredConnectScope,
    { datasetId, subsetId }: { datasetId: string; subsetId: string },
  ): Promise<EvaluationConversationDatasetSubset | null> {
    return this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .andWhere(`${ALIAS}.id = :subsetId`, { subsetId })
      .andWhere(`${ALIAS}.evaluationConversationDatasetId = :datasetId`, { datasetId })
      .getOne()
  }

  /**
   * Locks a subset of a dataset until the end of the transaction, before it is deleted: a record or
   * a run that names it waits, then finds it gone. False when the dataset has no such subset. Call
   * it inside `transactionService.run()`.
   */
  async lockOneOfDataset(
    connectScope: RequiredConnectScope,
    { datasetId, subsetId }: { datasetId: string; subsetId: string },
  ): Promise<boolean> {
    const subset = await this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .andWhere(`${ALIAS}.id = :subsetId`, { subsetId })
      .andWhere(`${ALIAS}.evaluationConversationDatasetId = :datasetId`, { datasetId })
      .setLock("pessimistic_write")
      .getOne()
    return subset !== null
  }

  /** The subsets of every dataset of the project, or of the datasets given, oldest first. */
  findAll(
    connectScope: RequiredConnectScope,
    { datasetIds }: { datasetIds?: string[] } = {},
  ): Promise<EvaluationConversationDatasetSubset[]> {
    const query = this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .orderBy(`${ALIAS}.createdAt`, "ASC")
      .addOrderBy(`${ALIAS}.id`, "ASC")
    if (datasetIds !== undefined) {
      if (datasetIds.length === 0) return Promise.resolve([])
      query.andWhere(`${ALIAS}.evaluationConversationDatasetId IN (:...datasetIds)`, {
        datasetIds,
      })
    }
    return query.getMany()
  }

  /** Gives a subset another name. False when no subset of the dataset has that id. */
  async rename(
    connectScope: RequiredConnectScope,
    { datasetId, subsetId, name }: { datasetId: string; subsetId: string; name: string },
  ): Promise<boolean> {
    const updatedCount = await this.connectRepo().updateManyBy({
      connectScope,
      where: { id: subsetId, evaluationConversationDatasetId: datasetId },
      fields: { name },
    })
    return updatedCount > 0
  }

  /**
   * Deletes a subset of a dataset: its records go with it, through the foreign key. False when no
   * subset of the dataset has that id.
   */
  async delete(
    connectScope: RequiredConnectScope,
    { datasetId, subsetId }: { datasetId: string; subsetId: string },
  ): Promise<boolean> {
    const deletedCount = await this.connectRepo().deleteManyBy({
      connectScope,
      where: { id: subsetId, evaluationConversationDatasetId: datasetId },
      softDelete: false,
    })
    return deletedCount > 0
  }

  private connectRepo(): ConnectRepository<EvaluationConversationDatasetSubset> {
    return new ConnectRepository(this.repo(), ALIAS)
  }

  private repo(): Repository<EvaluationConversationDatasetSubset> {
    return this.transactionService.getManager().getRepository(EvaluationConversationDatasetSubset)
  }
}
