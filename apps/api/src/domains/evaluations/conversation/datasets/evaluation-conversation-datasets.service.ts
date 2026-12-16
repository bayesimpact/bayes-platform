import { EVALUATION_CONVERSATION_DATASET_RECORD_MAX_LENGTH } from "@bayes-platform/api-contracts"
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import type { Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunsService } from "../runs/evaluation-conversation-runs.service"
import { EvaluationConversationDataset } from "./evaluation-conversation-dataset.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationDatasetRepository } from "./evaluation-conversation-dataset.repository"
import { contentHashOf } from "./records/evaluation-conversation-dataset-record.content-hash"
import { EvaluationConversationDatasetRecord } from "./records/evaluation-conversation-dataset-record.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationDatasetRecordRepository } from "./records/evaluation-conversation-dataset-record.repository"
import type {
  EvaluationConversationDatasetRecordOrigin,
  EvaluationConversationDatasetRecordStatus,
} from "./records/evaluation-conversation-dataset-record.types"
import type { EvaluationConversationDatasetSubset } from "./subsets/evaluation-conversation-dataset-subset.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import {
  EvaluationConversationDatasetSubsetRepository,
  isSubsetForeignKeyViolation,
} from "./subsets/evaluation-conversation-dataset-subset.repository"

/**
 * What becomes of a subset's records when it is deleted: they go with it, they stay in the dataset
 * out of any subset, or they move to another subset of the dataset.
 */
export type SubsetRecordsOnDelete =
  | { kind: "delete" }
  | { kind: "unassign" }
  | { kind: "move"; subsetId: string }

/** A subset of a dataset, and how many records it holds. */
export type EvaluationConversationDatasetSubsetWithCount = {
  subset: EvaluationConversationDatasetSubset
  recordCount: number
}

@Injectable()
export class EvaluationConversationDatasetsService {
  private readonly datasetConnectRepository: ConnectRepository<EvaluationConversationDataset>
  private readonly recordConnectRepository: ConnectRepository<EvaluationConversationDatasetRecord>

  constructor(
    @InjectRepository(EvaluationConversationDataset)
    evaluationConversationDatasetRepository: Repository<EvaluationConversationDataset>,
    @InjectRepository(EvaluationConversationDatasetRecord)
    evaluationConversationDatasetRecordRepository: Repository<EvaluationConversationDatasetRecord>,
    private readonly evaluationConversationRunsService: EvaluationConversationRunsService,
    private readonly recordRepository: EvaluationConversationDatasetRecordRepository,
    private readonly datasetRepository: EvaluationConversationDatasetRepository,
    private readonly subsetRepository: EvaluationConversationDatasetSubsetRepository,
    private readonly transactionService: TransactionService,
  ) {
    this.datasetConnectRepository = new ConnectRepository(
      evaluationConversationDatasetRepository,
      "evaluationConversationDatasets",
    )
    this.recordConnectRepository = new ConnectRepository(
      evaluationConversationDatasetRecordRepository,
      "evaluationConversationDatasetRecords",
    )
  }

  private sortNewestFirst = (a: EvaluationConversationDataset, b: EvaluationConversationDataset) =>
    b.updatedAt.getTime() - a.updatedAt.getTime()

  async listDatasets({
    connectScope,
  }: {
    connectScope: RequiredConnectScope
  }): Promise<EvaluationConversationDataset[]> {
    const datasets = await this.datasetConnectRepository.find(connectScope, {})
    return datasets.sort(this.sortNewestFirst)
  }

  /** Counts records of every dataset of the project in a single GROUP BY query. */
  async countRecordsByDatasetId({
    connectScope,
  }: {
    connectScope: RequiredConnectScope
  }): Promise<Record<string, number>> {
    const rows = await this.recordConnectRepository
      .newQueryBuilderWithConnectScope(connectScope)
      .select(
        "evaluationConversationDatasetRecords.evaluation_conversation_dataset_id",
        "datasetId",
      )
      .addSelect("COUNT(*)", "count")
      .groupBy("evaluationConversationDatasetRecords.evaluation_conversation_dataset_id")
      .getRawMany<{ datasetId: string; count: string }>()

    return Object.fromEntries(rows.map((row) => [row.datasetId, Number(row.count)]))
  }

  /**
   * Counts the validated records of every dataset of the project, or of the datasets given. A
   * dataset without validated records is missing.
   */
  countValidatedRecordsByDatasetId({
    connectScope,
    datasetIds,
  }: {
    connectScope: RequiredConnectScope
    datasetIds?: string[]
  }): Promise<Record<string, number>> {
    return this.recordRepository.countValidatedByDataset(connectScope, { datasetIds })
  }

  /** Counts the records of one dataset. */
  async countRecords({
    connectScope,
    datasetId,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
  }): Promise<number> {
    return this.recordRepository.countByDataset(connectScope, datasetId)
  }

  async listDatasetRecordsPaginated({
    connectScope,
    datasetId,
    page,
    limit,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    page: number
    limit: number
  }): Promise<{ records: EvaluationConversationDatasetRecord[]; total: number }> {
    const query = this.recordConnectRepository
      .newQueryBuilderWithConnectScope(connectScope)
      .andWhere(
        "evaluationConversationDatasetRecords.evaluation_conversation_dataset_id = :datasetId",
        { datasetId },
      )
      .orderBy("evaluationConversationDatasetRecords.created_at", "ASC")
      // Bulk-inserted records share created_at; the id tiebreaker keeps pages stable.
      .addOrderBy("evaluationConversationDatasetRecords.id", "ASC")
      .skip(page * limit)
      .take(limit)

    const [records, total] = await query.getManyAndCount()
    return { records, total }
  }

  async createDataset({
    connectScope,
    name,
  }: {
    connectScope: RequiredConnectScope
    name: string
  }): Promise<EvaluationConversationDataset> {
    if (!name.trim()) {
      throw new UnprocessableEntityException("Dataset name is required")
    }

    const dataset = await this.datasetConnectRepository.createAndSave(connectScope, {
      name,
    })

    return dataset
  }

  /**
   * Creates a dataset of the project under a new name, with a copy of each record of another one.
   * The runs stay with the original. A dataset of another project is not found.
   */
  async duplicateDataset({
    connectScope,
    datasetId,
    name,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    name: string
  }): Promise<EvaluationConversationDataset> {
    if (!name.trim()) {
      throw new UnprocessableEntityException("Dataset name is required")
    }

    return this.transactionService.run(async () => {
      const source = await this.datasetRepository.findOne(connectScope, datasetId)
      if (!source) {
        throw new NotFoundException(`Evaluation dataset with id ${datasetId} not found`)
      }
      const copy = await this.datasetRepository.createDataset(connectScope, name)
      // The copy gets a copy of each subset, which holds the copies of its records.
      const sourceSubsets = await this.subsetRepository.findAll(connectScope, {
        datasetIds: [source.id],
      })
      const copiedSubsetIds = await this.subsetRepository.createSubsets(connectScope, {
        datasetId: copy.id,
        names: sourceSubsets.map((subset) => subset.name),
      })
      const subsetIdMap = new Map<string, string>()
      for (const [index, subset] of sourceSubsets.entries()) {
        const copiedSubsetId = copiedSubsetIds[index]
        if (!copiedSubsetId) {
          throw new Error(
            `Duplicating dataset ${source.id} copied ${copiedSubsetIds.length} of its ${sourceSubsets.length} subsets`,
          )
        }
        subsetIdMap.set(subset.id, copiedSubsetId)
      }
      await this.recordRepository.copyRecords(connectScope, {
        fromDatasetId: source.id,
        toDatasetId: copy.id,
        subsetIdMap,
      })
      return copy
    })
  }

  async renameDataset({
    connectScope,
    datasetId,
    name,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    name: string
  }): Promise<EvaluationConversationDataset> {
    if (!name.trim()) {
      throw new UnprocessableEntityException("Dataset name is required")
    }

    const dataset = await this.datasetConnectRepository.getOneById(connectScope, datasetId)
    if (!dataset) {
      throw new NotFoundException(`Evaluation dataset with id ${datasetId} not found`)
    }

    dataset.name = name
    await this.datasetConnectRepository.saveOne(dataset)

    return dataset
  }

  async deleteDataset({
    connectScope,
    datasetId,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
  }): Promise<void> {
    const runs = await this.evaluationConversationRunsService.listRuns({ connectScope })
    await Promise.all(
      runs
        .filter((run) => run.evaluationConversationDatasetId === datasetId)
        .map((run) =>
          this.evaluationConversationRunsService.deleteRun({
            connectScope,
            evaluationConversationRunId: run.id,
          }),
        ),
    )

    // Dataset records are removed via the ON DELETE CASCADE FK when the dataset row is deleted.
    const isDeleted = await this.datasetConnectRepository.deleteOneById({
      connectScope,
      id: datasetId,
      softDelete: false,
    })

    if (!isDeleted) {
      throw new NotFoundException(`Evaluation dataset with id ${datasetId} not found`)
    }
  }

  async createRecord({
    connectScope,
    datasetId,
    origin,
    fields: { input, expectedOutput, subsetId = null },
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    origin: EvaluationConversationDatasetRecordOrigin
    /** `subsetId`: the subset of the dataset the record goes to; none leaves it in the dataset alone. */
    fields: { input: string; expectedOutput: string; subsetId?: string | null }
  }): Promise<EvaluationConversationDatasetRecord> {
    assertValidRecordFields({ input, expectedOutput })

    const dataset = await this.datasetConnectRepository.getOneById(connectScope, datasetId)
    if (!dataset) {
      throw new NotFoundException(`Evaluation dataset with id ${datasetId} not found`)
    }
    await this.assertSubsetOfDataset({ connectScope, datasetId, subsetId })

    return withSubsetNotFound(subsetId, () =>
      this.recordRepository.createRecord(connectScope, {
        evaluationConversationDatasetId: datasetId,
        evaluationConversationDatasetSubsetId: subsetId,
        input,
        expectedOutput,
        comment: null,
        origin,
      }),
    )
  }

  async createRecords({
    connectScope,
    datasetId,
    origin,
    records,
    subsetId = null,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    /** Where all the records come from. */
    origin: EvaluationConversationDatasetRecordOrigin
    records: Array<{ input: string; expectedOutput: string }>
    /** The subset of the dataset all the records go to; none leaves them in the dataset alone. */
    subsetId?: string | null
  }): Promise<EvaluationConversationDatasetRecord[]> {
    if (records.length === 0) {
      throw new UnprocessableEntityException("At least one record is required")
    }
    for (const record of records) {
      assertValidRecordFields(record)
    }

    const dataset = await this.datasetConnectRepository.getOneById(connectScope, datasetId)
    if (!dataset) {
      throw new NotFoundException(`Evaluation dataset with id ${datasetId} not found`)
    }
    await this.assertSubsetOfDataset({ connectScope, datasetId, subsetId })

    return withSubsetNotFound(subsetId, () =>
      this.recordRepository.createRecords(connectScope, {
        datasetId,
        subsetId,
        origin,
        records: records.map(({ input, expectedOutput }) => ({ input, expectedOutput })),
      }),
    )
  }

  async updateRecord({
    connectScope,
    datasetId,
    recordId,
    fields: { input, expectedOutput, subsetId },
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    recordId: string
    /**
     * `subsetId`: the subset of the dataset the record moves to, `null` to take it out of its
     * subset; none leaves it where it is.
     */
    fields: { input: string; expectedOutput: string; subsetId?: string | null }
  }): Promise<EvaluationConversationDatasetRecord> {
    assertValidRecordFields({ input, expectedOutput })
    if (subsetId !== undefined) {
      await this.assertSubsetOfDataset({ connectScope, datasetId, subsetId })
    }

    const record = await withSubsetNotFound(subsetId ?? null, () =>
      this.transactionService.run(() =>
        this.recordRepository.updateRecord(connectScope, {
          datasetId,
          recordId,
          input,
          expectedOutput,
          subsetId,
        }),
      ),
    )
    if (!record) {
      throw new NotFoundException(`Evaluation dataset record with id ${recordId} not found`)
    }
    return record
  }

  /**
   * Moves records of a dataset to one of its subsets, or out of their subset (`null`): all of them
   * or none, with a 404 when one is not a record of the dataset or the subset not one of its own.
   */
  async moveRecords({
    connectScope,
    datasetId,
    recordIds,
    subsetId,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    recordIds: string[]
    subsetId: string | null
  }): Promise<void> {
    const uniqueRecordIds = [...new Set(recordIds)]
    await this.transactionService.run(async () => {
      await this.assertSubsetOfDataset({ connectScope, datasetId, subsetId })
      const movedCount = await withSubsetNotFound(subsetId, () =>
        this.recordRepository.moveRecords(connectScope, {
          datasetId,
          recordIds: uniqueRecordIds,
          subsetId,
        }),
      )
      // Rolled back: a record of another dataset, or deleted meanwhile, moves nothing.
      if (movedCount !== uniqueRecordIds.length) {
        throw new NotFoundException(
          `${uniqueRecordIds.length - movedCount} of the records are not records of evaluation dataset ${datasetId}`,
        )
      }
    })
  }

  /**
   * Sets the status of records of a dataset: of all of them or none, with a 404 when one is not a
   * record of the dataset, and a 409 when the texts of one are not those the person read, which its
   * `contentHash` names: nobody validates a text they did not see.
   */
  async setRecordsStatus({
    connectScope,
    datasetId,
    records,
    status,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    records: { id: string; contentHash: string }[]
    status: EvaluationConversationDatasetRecordStatus
  }): Promise<void> {
    const contentHashById = new Map(records.map((record) => [record.id, record.contentHash]))
    const recordIds = [...contentHashById.keys()]
    await this.transactionService.run(async () => {
      const found = await this.recordRepository.findForUpdate(connectScope, {
        datasetId,
        recordIds,
      })
      if (found.length !== recordIds.length) {
        throw new NotFoundException(
          `${recordIds.length - found.length} of the records are not records of evaluation dataset ${datasetId}`,
        )
      }
      const changedRecords = found.filter(
        (record) => contentHashOf(record) !== contentHashById.get(record.id),
      )
      if (changedRecords.length > 0) {
        throw new ConflictException(
          `${changedRecords.length} of the records changed since they were read`,
        )
      }
      await this.recordRepository.setRecordsStatus(connectScope, { datasetId, recordIds, status })
    })
  }

  async deleteRecord({
    connectScope,
    datasetId,
    recordId,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    recordId: string
  }): Promise<void> {
    const deletedCount = await this.recordConnectRepository.deleteManyBy({
      connectScope,
      where: { id: recordId, evaluationConversationDatasetId: datasetId },
      softDelete: false,
    })

    if (deletedCount === 0) {
      throw new NotFoundException(`Evaluation dataset record with id ${recordId} not found`)
    }
  }

  /**
   * The subsets of every dataset of the project, oldest first, each with how many records it
   * holds, by dataset id. A dataset without subsets is missing.
   */
  async listSubsetsByDatasetId({
    connectScope,
    datasetIds,
  }: {
    connectScope: RequiredConnectScope
    /** Only the subsets of these datasets; none reads those of every dataset. */
    datasetIds?: string[]
  }): Promise<Record<string, EvaluationConversationDatasetSubsetWithCount[]>> {
    const [subsets, recordCountBySubsetId] = await Promise.all([
      this.subsetRepository.findAll(connectScope, { datasetIds }),
      this.recordRepository.countBySubset(connectScope, { datasetIds }),
    ])
    const subsetsByDatasetId: Record<string, EvaluationConversationDatasetSubsetWithCount[]> = {}
    for (const subset of subsets) {
      const datasetSubsets = subsetsByDatasetId[subset.evaluationConversationDatasetId] ?? []
      datasetSubsets.push({ subset, recordCount: recordCountBySubsetId[subset.id] ?? 0 })
      subsetsByDatasetId[subset.evaluationConversationDatasetId] = datasetSubsets
    }
    return subsetsByDatasetId
  }

  /** Creates an empty subset of a dataset of the project. */
  async createSubset({
    connectScope,
    datasetId,
    name,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    name: string
  }): Promise<EvaluationConversationDatasetSubset> {
    const subsetName = toSubsetName(name)
    const dataset = await this.datasetRepository.findOne(connectScope, datasetId)
    if (!dataset) {
      throw new NotFoundException(`Evaluation dataset with id ${datasetId} not found`)
    }
    await this.assertSubsetNameFree({ connectScope, datasetId, name: subsetName })
    return this.subsetRepository.createSubset(connectScope, { datasetId, name: subsetName })
  }

  /** Gives a subset of a dataset another name, and returns it with how many records it holds. */
  async renameSubset({
    connectScope,
    datasetId,
    subsetId,
    name,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    subsetId: string
    name: string
  }): Promise<EvaluationConversationDatasetSubsetWithCount> {
    const subsetName = toSubsetName(name)
    await this.assertSubsetNameFree({
      connectScope,
      datasetId,
      name: subsetName,
      exceptSubsetId: subsetId,
    })
    const isRenamed = await this.subsetRepository.rename(connectScope, {
      datasetId,
      subsetId,
      name: subsetName,
    })
    if (!isRenamed) throw subsetNotFound(subsetId)
    const subsets = await this.listSubsetsByDatasetId({ connectScope, datasetIds: [datasetId] })
    const renamed = subsets[datasetId]?.find(({ subset }) => subset.id === subsetId)
    // The subset was deleted since it was renamed.
    if (!renamed) throw subsetNotFound(subsetId)
    return renamed
  }

  /**
   * Deletes a subset of a dataset and the runs that asked it, as deleting a dataset deletes its
   * runs. Its records go with it (`delete`), stay in the dataset out of any subset (`unassign`), or
   * move to another subset of the dataset (`move`). The runs of the whole dataset keep their copy
   * of the records.
   */
  async deleteSubset({
    connectScope,
    datasetId,
    subsetId,
    records,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    subsetId: string
    records: SubsetRecordsOnDelete
  }): Promise<void> {
    const moveToSubsetId = records.kind === "move" ? records.subsetId : null
    if (moveToSubsetId === subsetId) {
      throw new UnprocessableEntityException(
        "The records of a subset cannot move to the subset itself",
      )
    }
    const pendingJobsOfRuns = await this.transactionService.run(async () => {
      // Locked first, in one order: a record or a run created meanwhile for either subset waits,
      // then fails, and two deletions that move records into each other's subset do not deadlock.
      const lockedIds = [subsetId, ...(moveToSubsetId ? [moveToSubsetId] : [])].sort()
      for (const lockedId of lockedIds) {
        const isLocked = await this.subsetRepository.lockOneOfDataset(connectScope, {
          datasetId,
          subsetId: lockedId,
        })
        if (!isLocked) throw subsetNotFound(lockedId)
      }
      if (records.kind !== "delete") {
        await this.recordRepository.moveRecordsOfSubset(connectScope, {
          datasetId,
          fromSubsetId: subsetId,
          toSubsetId: moveToSubsetId,
        })
      }
      // Read while the runs and their records exist: they go with the subset.
      const pendingJobs = await this.evaluationConversationRunsService.findPendingJobsOfSubsetRuns({
        connectScope,
        subsetId,
      })
      // Its records left, if any, and its runs, with their records, go with it through the
      // foreign keys.
      const isDeleted = await this.subsetRepository.delete(connectScope, { datasetId, subsetId })
      if (!isDeleted) throw subsetNotFound(subsetId)
      return pendingJobs
    })
    // Once the deletion is committed: one rolled back keeps the runs, which still need their jobs.
    await this.evaluationConversationRunsService.removePendingJobsOfDeletedRuns(pendingJobsOfRuns)
  }

  /**
   * Refuses, with a 409, a name another subset of the dataset already has, whatever its case: two
   * subsets of one name could not be told apart in a list. Two requests at the same instant can
   * still both pass: no constraint of the table holds the rule.
   */
  private async assertSubsetNameFree({
    connectScope,
    datasetId,
    name,
    exceptSubsetId,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    name: string
    exceptSubsetId?: string
  }): Promise<void> {
    if (
      await this.subsetRepository.isNameTaken(connectScope, { datasetId, name, exceptSubsetId })
    ) {
      throw new ConflictException(`A subset of this dataset is already named ${name}`)
    }
  }

  /** Refuses a subset that is not one of the dataset's, with a 404. `null` is no subset. */
  async assertSubsetOfDataset({
    connectScope,
    datasetId,
    subsetId,
  }: {
    connectScope: RequiredConnectScope
    datasetId: string
    subsetId: string | null
  }): Promise<void> {
    if (subsetId === null) return
    const subset = await this.subsetRepository.findOneOfDataset(connectScope, {
      datasetId,
      subsetId,
    })
    if (!subset) throw subsetNotFound(subsetId)
  }
}

/** A record needs an input and an expected output, each within the maximum length. */
function assertValidRecordFields({
  input,
  expectedOutput,
}: {
  input: string
  expectedOutput: string
}): void {
  if (!input.trim()) {
    throw new UnprocessableEntityException("Record input is required")
  }
  if (!expectedOutput.trim()) {
    throw new UnprocessableEntityException("Record expected output is required")
  }
  const max = EVALUATION_CONVERSATION_DATASET_RECORD_MAX_LENGTH
  if (input.length > max) {
    throw new UnprocessableEntityException(`Record input must be at most ${max} characters`)
  }
  if (expectedOutput.length > max) {
    throw new UnprocessableEntityException(
      `Record expected output must be at most ${max} characters`,
    )
  }
}

/** The name of a subset as it is stored: trimmed. A blank one is refused. */
function toSubsetName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) {
    throw new UnprocessableEntityException("Subset name is required")
  }
  return trimmed
}

/** One answer for a subset that does not exist and one of another dataset or project. */
function subsetNotFound(subsetId: string): NotFoundException {
  return new NotFoundException(`Evaluation dataset subset with id ${subsetId} not found`)
}

/**
 * Runs a write that names a subset of a dataset, and answers 404 when the subset was deleted since
 * it was checked: the foreign key refuses the write.
 */
async function withSubsetNotFound<T>(subsetId: string | null, write: () => Promise<T>): Promise<T> {
  try {
    return await write()
  } catch (error) {
    if (subsetId !== null && isSubsetForeignKeyViolation(error)) throw subsetNotFound(subsetId)
    throw error
  }
}
