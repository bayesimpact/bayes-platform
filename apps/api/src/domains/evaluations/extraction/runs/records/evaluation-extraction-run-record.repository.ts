import { Injectable } from "@nestjs/common"
import { In } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationExtractionRunRecord } from "./evaluation-extraction-run-record.entity"

/**
 * The run records' reads that go through a custom repository (ADR 0020). The rest of their
 * persistence is still in `EvaluationExtractionRunsService` and the run's workers.
 */
@Injectable()
export class EvaluationExtractionRunRecordRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /**
   * The records of some runs, each with its dataset record, in the order of each run. With
   * `datasetRecordId`, only the records of that dataset record.
   */
  listOfRuns(
    connectScope: RequiredConnectScope,
    runIds: string[],
    options?: { datasetRecordId: string },
  ): Promise<EvaluationExtractionRunRecord[]> {
    if (runIds.length === 0) return Promise.resolve([])
    return this.connectRepo().find(connectScope, {
      where: {
        evaluationExtractionRunId: In(runIds),
        ...(options === undefined
          ? {}
          : { evaluationExtractionDatasetRecordId: options.datasetRecordId }),
      },
      relations: { evaluationExtractionDatasetRecord: true },
      order: { createdAt: "ASC", evaluationExtractionDatasetRecordId: "ASC" },
    })
  }

  private connectRepo(): ConnectRepository<EvaluationExtractionRunRecord> {
    return new ConnectRepository(
      this.transactionService.getManager().getRepository(EvaluationExtractionRunRecord),
      "evaluationExtractionRunRecord",
    )
  }
}
