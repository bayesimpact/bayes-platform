import type {
  ConversationDatasetOutputDto,
  ConversationDatasetRecordOutputDto,
  ConversationDatasetSubsetOutputDto,
} from "@bayes-platform/eval-contracts"
import type {
  EvaluationConversationDatasetSubsetWithCount,
  EvaluationConversationDatasetsService,
} from "@/domains/evaluations/conversation/datasets/evaluation-conversation-datasets.service"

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
  subsets,
}: {
  dataset: ConversationDataset
  recordCount: number
  /** Its subsets, oldest first: none when it has none. */
  subsets: EvaluationConversationDatasetSubsetWithCount[] | undefined
}): ConversationDatasetOutputDto {
  return {
    id: dataset.id,
    name: dataset.name,
    recordCount,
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
  }
}

/** A subset of a dataset, and how many records it holds. */
export function toConversationDatasetSubsetDto({
  subset,
  recordCount,
}: EvaluationConversationDatasetSubsetWithCount): ConversationDatasetSubsetOutputDto {
  return { id: subset.id, name: subset.name, recordCount }
}
