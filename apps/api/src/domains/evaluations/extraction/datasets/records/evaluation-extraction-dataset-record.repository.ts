import { Injectable } from "@nestjs/common"
import { In, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import {
  EvaluationExtractionDatasetRecord,
  type EvaluationExtractionDatasetRecordData,
} from "./evaluation-extraction-dataset-record.entity"

@Injectable()
export class EvaluationExtractionDatasetRecordRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /**
   * The ids of the records of one dataset, the oldest first: the first `limit` of them, or all
   * when `limit` is null.
   */
  async listRecordIdsInOrder(
    connectScope: RequiredConnectScope,
    datasetId: string,
    limit: number | null,
  ): Promise<string[]> {
    const records = await this.connectRepo().find(connectScope, {
      where: { evaluationExtractionDatasetId: datasetId },
      select: { id: true },
      order: { createdAt: "ASC", id: "ASC" },
      ...(limit === null ? {} : { take: limit }),
    })
    return records.map((record) => record.id)
  }

  /** The data of the records of the scope with these ids, by id: an id of no record is left out. */
  async findDataByIds(
    connectScope: RequiredConnectScope,
    ids: string[],
  ): Promise<Map<string, EvaluationExtractionDatasetRecordData>> {
    if (ids.length === 0) return new Map()
    const records = await this.connectRepo().find(connectScope, {
      where: { id: In(ids) },
      select: { id: true, data: true },
    })
    return new Map(records.map((record) => [record.id, record.data]))
  }

  private connectRepo(): ConnectRepository<EvaluationExtractionDatasetRecord> {
    return new ConnectRepository(this.repo(), "evaluationExtractionDatasetRecord")
  }

  private repo(): Repository<EvaluationExtractionDatasetRecord> {
    return this.transactionService.getManager().getRepository(EvaluationExtractionDatasetRecord)
  }
}
