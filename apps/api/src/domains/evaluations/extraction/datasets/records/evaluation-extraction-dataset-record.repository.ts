import { Injectable } from "@nestjs/common"
import type { Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationExtractionDatasetRecord } from "./evaluation-extraction-dataset-record.entity"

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

  private connectRepo(): ConnectRepository<EvaluationExtractionDatasetRecord> {
    return new ConnectRepository(this.repo(), "evaluationExtractionDatasetRecord")
  }

  private repo(): Repository<EvaluationExtractionDatasetRecord> {
    return this.transactionService.getManager().getRepository(EvaluationExtractionDatasetRecord)
  }
}
