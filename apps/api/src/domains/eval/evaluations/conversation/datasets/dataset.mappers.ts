import type {
  ConversationDatasetOutputDto,
  ConversationDatasetRecordOutputDto,
  ConversationDatasetSubsetOutputDto,
  EvalConversationDatasetsRoutes,
} from "@bayes-platform/eval-contracts"
import type { SchemaRouteInput } from "@/common/schema-route/schema-route.types"
import type {
  EvaluationConversationDatasetSubsetWithCount,
  EvaluationConversationDatasetsService,
  SubsetRecordsOnDelete,
} from "@/domains/evaluations/conversation/datasets/evaluation-conversation-datasets.service"
import { contentHashOf } from "@/domains/evaluations/conversation/datasets/records/evaluation-conversation-dataset-record.content-hash"

/**
 * What the deletion of a subset does with its records, from the query of the route. The query's
 * schema already pairs `moveToSubsetId` with `records=move`.
 */
export function subsetRecordsOnDeleteOf({
  records,
  moveToSubsetId,
}: SchemaRouteInput<
  typeof EvalConversationDatasetsRoutes.deleteSubset
>["query"]): SubsetRecordsOnDelete {
  switch (records) {
    case "delete":
    case "unassign":
      return { kind: records }
    case "move":
      if (moveToSubsetId === undefined) {
        throw new Error("The query schema lets records=move through without moveToSubsetId")
      }
      return { kind: "move", subsetId: moveToSubsetId }
    default:
      return records satisfies never
  }
}

type ConversationDataset = Awaited<
  ReturnType<EvaluationConversationDatasetsService["listDatasets"]>
>[number]

type ConversationDatasetRecord = Awaited<
  ReturnType<EvaluationConversationDatasetsService["listDatasetRecordsPaginated"]>
>["records"][number]

/** A copy of `toEvaluationConversationDatasetDto`, with the fields Evaluation reads. */
export function toConversationDatasetDto({
  dataset,
  recordCount,
  validatedRecordCount,
  subsets,
}: {
  dataset: ConversationDataset
  recordCount: number
  /** How many of its records a person validated: none when none is. */
  validatedRecordCount: number | undefined
  /** Its subsets, oldest first: none when it has none. */
  subsets: EvaluationConversationDatasetSubsetWithCount[] | undefined
}): ConversationDatasetOutputDto {
  return {
    id: dataset.id,
    name: dataset.name,
    recordCount,
    validatedRecordCount: validatedRecordCount ?? 0,
    subsets: (subsets ?? []).map(toConversationDatasetSubsetDto),
    updatedAt: dataset.updatedAt.getTime(),
  }
}

/** A record of a dataset, with the fields Evaluation reads. */
export function toConversationDatasetRecordDto(
  record: ConversationDatasetRecord,
): ConversationDatasetRecordOutputDto {
  return {
    id: record.id,
    input: record.input,
    expectedOutput: record.expectedOutput,
    comment: record.comment,
    subsetId: record.evaluationConversationDatasetSubsetId,
    status: record.status,
    origin: record.origin,
    contentHash: contentHashOf(record),
  }
}

/** A subset of a dataset, and how many records it holds. */
export function toConversationDatasetSubsetDto({
  subset,
  recordCount,
}: EvaluationConversationDatasetSubsetWithCount): ConversationDatasetSubsetOutputDto {
  return { id: subset.id, name: subset.name, recordCount }
}
