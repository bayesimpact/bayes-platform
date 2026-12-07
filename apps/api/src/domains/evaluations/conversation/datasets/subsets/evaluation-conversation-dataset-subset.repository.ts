import { Injectable } from "@nestjs/common"
import type { Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationConversationDatasetSubset } from "./evaluation-conversation-dataset-subset.entity"

const ALIAS = "evaluationConversationDatasetSubset"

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
