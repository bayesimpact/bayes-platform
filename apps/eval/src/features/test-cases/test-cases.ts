import type {
  ConversationDatasetOutputDto,
  CreateReviewerTestCaseInputDto,
} from "@bayes-platform/eval-contracts"
import { type JudgeFormValues, NEW_DATASET, type ReviewedTestCase } from "./schemas"

/** The reply of the agent being saved as a test case. */
export type TestCaseReply = {
  agentMessageId: string
  answer: string
}

/** A dataset a test case can join, as the first step lists it. */
export type TestCaseDataset = Pick<ConversationDatasetOutputDto, "id" | "name" | "recordCount">

/** What the person settles before anything is drafted. */
export type TestCaseJudgement = {
  /** Whether the agent should keep giving the answer, or stop giving it. */
  verdict: JudgeFormValues["verdict"]
  /** What makes the answer good or bad, kept with the record. A bad answer always has one. */
  comment: string
  /**
   * Where the record goes: a dataset to create when it has no id. The name is kept, so the review
   * still says it when the dataset leaves the list meanwhile.
   */
  dataset: { id: string | null; name: string }
}

/**
 * What the first step opens with: what the person settled before they came back from the review,
 * or a good answer in the first dataset. A dataset deleted meanwhile gives way to the first one.
 */
export function judgeFormValuesOf(
  datasets: TestCaseDataset[],
  judgement: TestCaseJudgement | null,
): JudgeFormValues {
  const firstChoice = datasets[0]?.id ?? NEW_DATASET
  if (judgement === null) {
    return { verdict: "good", comment: "", datasetId: firstChoice, newDatasetName: "" }
  }
  const { verdict, comment, dataset } = judgement
  if (dataset.id === null) {
    return { verdict, comment, datasetId: NEW_DATASET, newDatasetName: dataset.name }
  }
  const isListed = datasets.some((candidate) => candidate.id === dataset.id)
  return {
    verdict,
    comment,
    datasetId: isListed ? dataset.id : firstChoice,
    newDatasetName: "",
  }
}

export function judgementOf(
  values: JudgeFormValues,
  datasets: TestCaseDataset[],
): TestCaseJudgement {
  const picked = datasets.find((candidate) => candidate.id === values.datasetId)
  return {
    verdict: values.verdict,
    comment: values.comment,
    dataset: picked
      ? { id: picked.id, name: picked.name }
      : { id: null, name: values.newDatasetName },
  }
}

/** The record to save, from what the person judged and the texts they reviewed. */
export function testCaseInputOf(
  { comment, dataset }: TestCaseJudgement,
  { input, expectedOutput }: ReviewedTestCase,
): CreateReviewerTestCaseInputDto {
  return {
    datasetId: dataset.id,
    newDatasetName: dataset.id === null ? dataset.name : null,
    input,
    expectedOutput,
    comment: comment.trim() || null,
  }
}
