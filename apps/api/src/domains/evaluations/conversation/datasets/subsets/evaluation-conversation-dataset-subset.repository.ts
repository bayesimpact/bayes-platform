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
   * Creates several subsets of one dataset at once, in the order of the names, and returns their
   * ids in that order. Each one is created a millisecond after the one before, on the database's
   * clock, which dates every other subset: they list in that order, before any subset created
   * after them.
   */
  async createSubsets(
    connectScope: RequiredConnectScope,
    { datasetId, names }: { datasetId: string; names: string[] },
  ): Promise<string[]> {
    if (names.length === 0) return []
    const result = await this.repo()
      .createQueryBuilder()
      .insert()
      .into(EvaluationConversationDatasetSubset)
      .values(
        names.map((name, index) => ({
          organizationId: connectScope.organizationId,
          projectId: connectScope.projectId,
          evaluationConversationDatasetId: datasetId,
          name,
          // `index` is a number the loop gives, never a value of the request.
          createdAt: () => `now() + ${index} * interval '1 millisecond'`,
        })),
      )
      .returning(["id"])
      .execute()
    return result.identifiers.map((identifier) => {
      const id: unknown = identifier.id
      if (typeof id !== "string") throw new Error("A created subset came back without its id")
      return id
    })
  }

  /**
   * Whether another subset of the dataset already has this name, whatever its case: none of its
   * subsets shares a name with another.
   */
  async isNameTaken(
    connectScope: RequiredConnectScope,
    {
      datasetId,
      name,
      exceptSubsetId,
    }: {
      datasetId: string
      name: string
      /** The subset being renamed, which may keep its name or change its case. */
      exceptSubsetId?: string
    },
  ): Promise<boolean> {
    const query = this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .andWhere(`${ALIAS}.evaluationConversationDatasetId = :datasetId`, { datasetId })
      .andWhere(`LOWER(${ALIAS}.name) = LOWER(:name)`, { name })
    if (exceptSubsetId !== undefined) {
      query.andWhere(`${ALIAS}.id != :exceptSubsetId`, { exceptSubsetId })
    }
    return (await query.getCount()) > 0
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
