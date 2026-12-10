import { Injectable } from "@nestjs/common"
import { In } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationExtractionRunRecord } from "./evaluation-extraction-run-record.entity"

/** What the comparison of the runs of a series reads of a record. */
export type ExtractionRunRecordForComparison = Pick<
  EvaluationExtractionRunRecord,
  | "id"
  | "evaluationExtractionRunId"
  | "evaluationExtractionDatasetRecordId"
  | "status"
  | "comparison"
>

/**
 * The run records' reads that go through a custom repository (ADR 0020). The rest of their
 * persistence is still in `EvaluationExtractionRunsService` and the run's workers.
 */
@Injectable()
export class EvaluationExtractionRunRecordRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /**
   * The records of some runs, without their dataset record, with only what their comparison
   * reads: not the agent's raw output, which can be long.
   */
  listOfRuns(
    connectScope: RequiredConnectScope,
    runIds: string[],
  ): Promise<ExtractionRunRecordForComparison[]> {
    if (runIds.length === 0) return Promise.resolve([])
    return this.connectRepo().find(connectScope, {
      select: {
        id: true,
        evaluationExtractionRunId: true,
        evaluationExtractionDatasetRecordId: true,
        status: true,
        comparison: true,
      },
      where: { evaluationExtractionRunId: In(runIds) },
      order: { createdAt: "ASC", evaluationExtractionDatasetRecordId: "ASC" },
    })
  }

  /** The records of some runs for one dataset record, each with that dataset record. */
  listOfRunsForDatasetRecord(
    connectScope: RequiredConnectScope,
    runIds: string[],
    datasetRecordId: string,
  ): Promise<EvaluationExtractionRunRecord[]> {
    if (runIds.length === 0) return Promise.resolve([])
    return this.connectRepo().find(connectScope, {
      where: {
        evaluationExtractionRunId: In(runIds),
        evaluationExtractionDatasetRecordId: datasetRecordId,
      },
      relations: { evaluationExtractionDatasetRecord: true },
      order: { createdAt: "ASC" },
    })
  }

  private connectRepo(): ConnectRepository<EvaluationExtractionRunRecord> {
    return new ConnectRepository(
      this.transactionService.getManager().getRepository(EvaluationExtractionRunRecord),
      "evaluationExtractionRunRecord",
    )
  }
}
