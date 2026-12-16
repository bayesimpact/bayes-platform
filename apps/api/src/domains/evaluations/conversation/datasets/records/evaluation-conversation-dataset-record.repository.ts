import { Injectable } from "@nestjs/common"
import { In, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { contentHashOf } from "./evaluation-conversation-dataset-record.content-hash"
import { EvaluationConversationDatasetRecord } from "./evaluation-conversation-dataset-record.entity"
import type {
  EvaluationConversationDatasetRecordOrigin,
  EvaluationConversationDatasetRecordStatus,
} from "./evaluation-conversation-dataset-record.types"

export type CreateEvaluationConversationDatasetRecordFields = Pick<
  EvaluationConversationDatasetRecord,
  "evaluationConversationDatasetId" | "input" | "expectedOutput" | "comment" | "origin"
> &
  Partial<Pick<EvaluationConversationDatasetRecord, "evaluationConversationDatasetSubsetId">>

const ALIAS = "evaluationConversationDatasetRecord"

@Injectable()
export class EvaluationConversationDatasetRecordRepository {
  /**
   * The most record ids one query of `findByIdsInOrder` binds. Postgres binds at most 65 535
   * parameters in a query, and a series may fix more records than that. Tests lower it.
   */
  static recordIdsPerQuery = 10_000

  constructor(private readonly transactionService: TransactionService) {}

  createRecord(
    connectScope: RequiredConnectScope,
    fields: CreateEvaluationConversationDatasetRecordFields,
  ): Promise<EvaluationConversationDatasetRecord> {
    return this.connectRepo().createAndSave(connectScope, fields)
  }

  /**
   * Creates several records of one dataset at once, all in one subset of it or in none. A subset
   * deleted meanwhile fails the foreign key (`isSubsetForeignKeyViolation`).
   */
  createRecords(
    connectScope: RequiredConnectScope,
    {
      datasetId,
      subsetId,
      origin,
      records,
    }: {
      datasetId: string
      subsetId: string | null
      origin: EvaluationConversationDatasetRecordOrigin
      records: Array<{ input: string; expectedOutput: string }>
    },
  ): Promise<EvaluationConversationDatasetRecord[]> {
    return this.connectRepo().createAndSaveMany({
      connectScope,
      entities: records.map((record) => ({
        evaluationConversationDatasetId: datasetId,
        evaluationConversationDatasetSubsetId: subsetId,
        input: record.input,
        expectedOutput: record.expectedOutput,
        origin,
      })),
    })
  }

  /**
   * The records of a dataset with those ids, locked until the transaction ends, always in the same
   * order so two changes of the same records wait for each other. Call it inside
   * `transactionService.run()`.
   */
  findForUpdate(
    connectScope: RequiredConnectScope,
    { datasetId, recordIds }: { datasetId: string; recordIds: string[] },
  ): Promise<EvaluationConversationDatasetRecord[]> {
    return this.connectRepo().find(connectScope, {
      where: { id: In(recordIds), evaluationConversationDatasetId: datasetId },
      order: { id: "ASC" },
      lock: { mode: "pessimistic_write" },
    })
  }

  /**
   * Changes the texts of a record of a dataset, and moves it to another subset when `subsetId` is
   * given (`null` takes it out of its subset). Other texts put the record back to draft: nobody
   * reviewed them yet. The spaces around a text do not count. None when the dataset has no record
   * with that id. The record is locked, so its status cannot change between the read and the save:
   * call it inside `transactionService.run()`.
   */
  async updateRecord(
    connectScope: RequiredConnectScope,
    {
      datasetId,
      recordId,
      input,
      expectedOutput,
      subsetId,
    }: {
      datasetId: string
      recordId: string
      input: string
      expectedOutput: string
      subsetId?: string | null
    },
  ): Promise<EvaluationConversationDatasetRecord | null> {
    const [record] = await this.findForUpdate(connectScope, { datasetId, recordIds: [recordId] })
    if (!record) return null
    if (contentHashOf(record) !== contentHashOf({ input, expectedOutput })) {
      record.status = "draft"
    }
    record.input = input
    record.expectedOutput = expectedOutput
    if (subsetId !== undefined) record.evaluationConversationDatasetSubsetId = subsetId
    await this.connectRepo().saveOne(record)
    return record
  }

  /**
   * Moves records of a dataset to one of its subsets, or out of their subset (`null`), and returns
   * how many of them the dataset holds: an id of another dataset or project moves nothing. A
   * subset deleted meanwhile fails the foreign key (`isSubsetForeignKeyViolation`).
   */
  moveRecords(
    connectScope: RequiredConnectScope,
    {
      datasetId,
      recordIds,
      subsetId,
    }: { datasetId: string; recordIds: string[]; subsetId: string | null },
  ): Promise<number> {
    return this.connectRepo().updateManyBy({
      connectScope,
      where: { id: In(recordIds), evaluationConversationDatasetId: datasetId },
      fields: { evaluationConversationDatasetSubsetId: subsetId },
    })
  }

  /** Sets the status of records of a dataset: an id of another dataset or project changes nothing. */
  async setRecordsStatus(
    connectScope: RequiredConnectScope,
    {
      datasetId,
      recordIds,
      status,
    }: {
      datasetId: string
      recordIds: string[]
      status: EvaluationConversationDatasetRecordStatus
    },
  ): Promise<void> {
    await this.connectRepo().updateManyBy({
      connectScope,
      where: { id: In(recordIds), evaluationConversationDatasetId: datasetId },
      fields: { status },
    })
  }

  /**
   * Moves every record of a subset of a dataset to another of its subsets, or out of any subset
   * (`null`), and returns how many moved.
   */
  moveRecordsOfSubset(
    connectScope: RequiredConnectScope,
    {
      datasetId,
      fromSubsetId,
      toSubsetId,
    }: { datasetId: string; fromSubsetId: string; toSubsetId: string | null },
  ): Promise<number> {
    return this.connectRepo().updateManyBy({
      connectScope,
      where: {
        evaluationConversationDatasetId: datasetId,
        evaluationConversationDatasetSubsetId: fromSubsetId,
      },
      fields: { evaluationConversationDatasetSubsetId: toSubsetId },
    })
  }

  /**
   * The records a run asks: those of its dataset, or of its subset alone, in the order they were
   * added, and only the first ones when `limit` is given.
   */
  findForRun(
    connectScope: RequiredConnectScope,
    {
      datasetId,
      subsetId,
      limit,
    }: { datasetId: string; subsetId: string | null; limit: number | null },
  ): Promise<EvaluationConversationDatasetRecord[]> {
    const query = this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .andWhere(`${ALIAS}.evaluationConversationDatasetId = :datasetId`, { datasetId })
      .orderBy(`${ALIAS}.createdAt`, "ASC")
      .addOrderBy(`${ALIAS}.id`, "ASC")
    if (subsetId !== null) {
      query.andWhere(`${ALIAS}.evaluationConversationDatasetSubsetId = :subsetId`, { subsetId })
    }
    if (limit !== null) query.take(limit)
    return query.getMany()
  }

  /** Number of records of one subset, in a single COUNT query. */
  countOfSubset(connectScope: RequiredConnectScope, subsetId: string): Promise<number> {
    return this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .andWhere(`${ALIAS}.evaluationConversationDatasetSubsetId = :subsetId`, { subsetId })
      .getCount()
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
   * Number of validated records of each dataset of the project, or of the datasets given, in a
   * single GROUP BY query. A dataset without validated records is missing.
   */
  async countValidatedByDataset(
    connectScope: RequiredConnectScope,
    { datasetIds }: { datasetIds?: string[] } = {},
  ): Promise<Record<string, number>> {
    if (datasetIds !== undefined && datasetIds.length === 0) return {}
    const query = this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .select(`${ALIAS}.evaluation_conversation_dataset_id`, "datasetId")
      .addSelect("COUNT(*)", "count")
      .andWhere(`${ALIAS}.status = :status`, { status: "validated" })
      .groupBy(`${ALIAS}.evaluation_conversation_dataset_id`)
    if (datasetIds !== undefined) {
      query.andWhere(`${ALIAS}.evaluationConversationDatasetId IN (:...datasetIds)`, { datasetIds })
    }
    const rows = await query.getRawMany<{ datasetId: string; count: string }>()
    return Object.fromEntries(rows.map((row) => [row.datasetId, Number(row.count)]))
  }

  /**
   * Number of records of each subset of the project, or of the subsets of the datasets given, in a
   * single GROUP BY query. A subset without records is missing.
   */
  async countBySubset(
    connectScope: RequiredConnectScope,
    { datasetIds }: { datasetIds?: string[] } = {},
  ): Promise<Record<string, number>> {
    if (datasetIds !== undefined && datasetIds.length === 0) return {}
    const query = this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .select(`${ALIAS}.evaluation_conversation_dataset_subset_id`, "subsetId")
      .addSelect("COUNT(*)", "count")
      .andWhere(`${ALIAS}.evaluation_conversation_dataset_subset_id IS NOT NULL`)
      .groupBy(`${ALIAS}.evaluation_conversation_dataset_subset_id`)
    if (datasetIds !== undefined) {
      query.andWhere(`${ALIAS}.evaluationConversationDatasetId IN (:...datasetIds)`, { datasetIds })
    }
    const rows = await query.getRawMany<{ subsetId: string; count: string }>()
    return Object.fromEntries(rows.map((row) => [row.subsetId, Number(row.count)]))
  }

  /**
   * The ids of the records a run asks, in the order of `findForRun`: those of one dataset, or of
   * one subset of it, the oldest first, and only the first `limit` of them when it is not null.
   */
  async listRecordIdsInOrder(
    connectScope: RequiredConnectScope,
    {
      datasetId,
      subsetId,
      limit,
    }: { datasetId: string; subsetId: string | null; limit: number | null },
  ): Promise<string[]> {
    const records = await this.connectRepo().find(connectScope, {
      where: {
        evaluationConversationDatasetId: datasetId,
        ...(subsetId === null ? {} : { evaluationConversationDatasetSubsetId: subsetId }),
      },
      select: { id: true },
      order: { createdAt: "ASC", id: "ASC" },
      ...(limit === null ? {} : { take: limit }),
    })
    return records.map((record) => record.id)
  }

  /**
   * The records of one dataset with the given ids, in the order of the ids. An id the dataset
   * does not hold is skipped, and an id given twice gives one record. The ids are loaded in
   * chunks of `recordIdsPerQuery`, each one query.
   */
  async findByIdsInOrder(
    connectScope: RequiredConnectScope,
    { datasetId, recordIds }: { datasetId: string; recordIds: string[] },
  ): Promise<EvaluationConversationDatasetRecord[]> {
    const uniqueIds = [...new Set(recordIds)]
    const chunkSize = EvaluationConversationDatasetRecordRepository.recordIdsPerQuery
    const foundRecords: EvaluationConversationDatasetRecord[] = []
    for (let start = 0; start < uniqueIds.length; start += chunkSize) {
      const chunkRecords = await this.connectRepo().find(connectScope, {
        where: {
          evaluationConversationDatasetId: datasetId,
          id: In(uniqueIds.slice(start, start + chunkSize)),
        },
      })
      foundRecords.push(...chunkRecords)
    }
    const positionById = new Map(uniqueIds.map((recordId, position) => [recordId, position]))
    return foundRecords.sort(
      (first, second) => (positionById.get(first.id) ?? 0) - (positionById.get(second.id) ?? 0),
    )
  }

  /**
   * Copies the records of one dataset of the project into another, with their comments,
   * their statuses and their origins. The copies keep the order of the originals: each one is created a microsecond after the one before.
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
         "status", "origin", "created_at", "updated_at")
      SELECT "record"."organization_id", "record"."project_id", $4, "subset_map"."to_id",
        "record"."input", "record"."expected_output", "record"."comment",
        "record"."status", "record"."origin",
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
