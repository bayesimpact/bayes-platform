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
   * Number of records of each subset of the project, in a single GROUP BY query. A subset without
   * records is missing.
   */
  async countBySubset(connectScope: RequiredConnectScope): Promise<Record<string, number>> {
    const rows = await this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .select(
        "evaluationConversationDatasetRecord.evaluation_conversation_dataset_subset_id",
        "subsetId",
      )
      .addSelect("COUNT(*)", "count")
      .andWhere(
        "evaluationConversationDatasetRecord.evaluation_conversation_dataset_subset_id IS NOT NULL",
      )
      .groupBy("evaluationConversationDatasetRecord.evaluation_conversation_dataset_subset_id")
      .getRawMany<{ subsetId: string; count: string }>()
    return Object.fromEntries(rows.map((row) => [row.subsetId, Number(row.count)]))
  }

  /**
   * Copies the records of one dataset of the project into another, with their comments. The
   * copies keep the order of the originals: each one is created a microsecond after the one before.
   * A record of a subset goes to the subset that `subsetIdMap` maps it to, in the other dataset.
   */
  async copyRecords(
    connectScope: RequiredConnectScope,
    {
      fromDatasetId,
      toDatasetId,
      subsetIdMap,
    }: { fromDatasetId: string; toDatasetId: string; subsetIdMap: Map<string, string> },
  ): Promise<void> {
    await this.transactionService.getManager().query(
      `INSERT INTO "evaluation_conversation_dataset_record"
        ("organization_id", "project_id", "evaluation_conversation_dataset_id",
         "evaluation_conversation_dataset_subset_id", "input", "expected_output", "comment",
         "created_at", "updated_at")
      SELECT "record"."organization_id", "record"."project_id", $4, "subset_map"."to_id",
        "record"."input", "record"."expected_output", "record"."comment",
        now() + (row_number() OVER (ORDER BY "record"."created_at", "record"."id"))
          * interval '1 microsecond',
        now()
      FROM "evaluation_conversation_dataset_record" "record"
      LEFT JOIN unnest($5::uuid[], $6::uuid[]) AS "subset_map"("from_id", "to_id")
        ON "subset_map"."from_id" = "record"."evaluation_conversation_dataset_subset_id"
      WHERE "record"."organization_id" = $1
        AND "record"."project_id" = $2
        AND "record"."evaluation_conversation_dataset_id" = $3
        AND "record"."deleted_at" IS NULL`,
      [
        connectScope.organizationId,
        connectScope.projectId,
        fromDatasetId,
        toDatasetId,
        [...subsetIdMap.keys()],
        [...subsetIdMap.values()],
      ],
    )
  }

  private connectRepo(): ConnectRepository<EvaluationConversationDatasetRecord> {
    return new ConnectRepository(this.repo(), "evaluationConversationDatasetRecord")
  }

  private repo(): Repository<EvaluationConversationDatasetRecord> {
    return this.transactionService.getManager().getRepository(EvaluationConversationDatasetRecord)
  }
}
