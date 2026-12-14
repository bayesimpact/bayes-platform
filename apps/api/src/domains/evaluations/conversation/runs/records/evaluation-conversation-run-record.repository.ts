import { Injectable } from "@nestjs/common"
import { In, IsNull } from "typeorm"
import type { QueryDeepPartialEntity } from "typeorm/query-builder/QueryPartialEntity"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationConversationRunRecord } from "./evaluation-conversation-run-record.entity"

type RunRecordResult = Pick<
  EvaluationConversationRunRecord,
  "output" | "formState" | "score" | "errorDetails" | "traceId"
> & { status: "graded" | "error" }

/** What the comparison of the runs of a series reads of a record. */
export type ConversationRunRecordForComparison = Pick<
  EvaluationConversationRunRecord,
  | "id"
  | "evaluationConversationRunId"
  | "evaluationConversationDatasetRecordId"
  | "status"
  | "score"
  | "input"
  | "expectedOutput"
>

// Bulk-inserted records share created_at; the id keeps one order from one read to the next.
const RUN_ORDER = { createdAt: "ASC", id: "ASC" } as const

@Injectable()
export class EvaluationConversationRunRecordRepository {
  constructor(private readonly transactionService: TransactionService) {}

  findForProcessing(connectScope: RequiredConnectScope, id: string) {
    return this.connectRepo().getOneById(connectScope, id)
  }

  /** A cancellation that happened during the LLM call must win over its result. */
  async finishIfRunning(
    connectScope: RequiredConnectScope,
    id: string,
    result: RunRecordResult,
  ): Promise<void> {
    await this.connectRepo().updateManyBy({
      connectScope,
      where: { id, status: "running" },
      // JSONB contains plain JSON, not TypeORM's nested update expressions.
      fields: result as QueryDeepPartialEntity<EvaluationConversationRunRecord>,
    })
  }

  async resetForRetry(connectScope: RequiredConnectScope, ids: string[]): Promise<void> {
    await this.connectRepo().updateManyBy({
      connectScope,
      where: { id: In(ids) },
      fields: {
        status: "running",
        output: null,
        formState: null,
        score: null,
        errorDetails: null,
        traceId: null,
      },
    })
  }

  /**
   * The records of some runs, in the order of each run, with only what their comparison reads:
   * not the agent's answer nor its form state, which can be long.
   */
  listOfRuns(
    connectScope: RequiredConnectScope,
    runIds: string[],
  ): Promise<ConversationRunRecordForComparison[]> {
    if (runIds.length === 0) return Promise.resolve([])
    return this.connectRepo().find(connectScope, {
      select: {
        id: true,
        evaluationConversationRunId: true,
        evaluationConversationDatasetRecordId: true,
        status: true,
        score: true,
        input: true,
        expectedOutput: true,
      },
      where: { evaluationConversationRunId: In(runIds) },
      order: RUN_ORDER,
    })
  }

  /**
   * The whole records of some runs for one dataset record, in the order of each run: when
   * `datasetRecordId` is null, those whose dataset record was deleted.
   */
  listOfRunsForDatasetRecord(
    connectScope: RequiredConnectScope,
    runIds: string[],
    datasetRecordId: string | null,
  ): Promise<EvaluationConversationRunRecord[]> {
    if (runIds.length === 0) return Promise.resolve([])
    return this.connectRepo().find(connectScope, {
      where: {
        evaluationConversationRunId: In(runIds),
        evaluationConversationDatasetRecordId: datasetRecordId ?? IsNull(),
      },
      order: RUN_ORDER,
    })
  }

  private connectRepo(): ConnectRepository<EvaluationConversationRunRecord> {
    return new ConnectRepository(
      this.transactionService.getManager().getRepository(EvaluationConversationRunRecord),
      "evaluationConversationRunRecord",
    )
  }
}
