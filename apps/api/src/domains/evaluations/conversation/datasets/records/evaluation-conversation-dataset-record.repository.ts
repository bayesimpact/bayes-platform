import { Injectable } from "@nestjs/common"
import type { Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationConversationDatasetRecord } from "./evaluation-conversation-dataset-record.entity"

export type CreateEvaluationConversationDatasetRecordFields = Pick<
  EvaluationConversationDatasetRecord,
  "evaluationConversationDatasetId" | "input" | "expectedOutput" | "comment"
>

@Injectable()
export class EvaluationConversationDatasetRecordRepository {
  constructor(private readonly transactionService: TransactionService) {}

  createRecord(
    connectScope: RequiredConnectScope,
    fields: CreateEvaluationConversationDatasetRecordFields,
  ): Promise<EvaluationConversationDatasetRecord> {
    return this.connectRepo().createAndSave(connectScope, fields)
  }

  /** Number of records of one dataset, in a single COUNT query. */
  countByDataset(connectScope: RequiredConnectScope, datasetId: string): Promise<number> {
    return this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .andWhere(
        "evaluationConversationDatasetRecord.evaluationConversationDatasetId = :datasetId",
        {
          datasetId,
        },
      )
      .getCount()
  }

  /**
   * Copies the records of one dataset of the project into another, with their comments. The
   * copies keep the order of the originals: each one is created a microsecond after the one before.
   */
  async copyRecords(
    connectScope: RequiredConnectScope,
    { fromDatasetId, toDatasetId }: { fromDatasetId: string; toDatasetId: string },
  ): Promise<void> {
    await this.transactionService.getManager().query(
      `INSERT INTO "evaluation_conversation_dataset_record"
        ("organization_id", "project_id", "evaluation_conversation_dataset_id", "input",
         "expected_output", "comment", "created_at", "updated_at")
      SELECT "organization_id", "project_id", $4, "input", "expected_output", "comment",
        now() + (row_number() OVER (ORDER BY "created_at", "id")) * interval '1 microsecond',
        now()
      FROM "evaluation_conversation_dataset_record"
      WHERE "organization_id" = $1
        AND "project_id" = $2
        AND "evaluation_conversation_dataset_id" = $3
        AND "deleted_at" IS NULL`,
      [connectScope.organizationId, connectScope.projectId, fromDatasetId, toDatasetId],
    )
  }

  private connectRepo(): ConnectRepository<EvaluationConversationDatasetRecord> {
    return new ConnectRepository(this.repo(), "evaluationConversationDatasetRecord")
  }

  private repo(): Repository<EvaluationConversationDatasetRecord> {
    return this.transactionService.getManager().getRepository(EvaluationConversationDatasetRecord)
  }
}
