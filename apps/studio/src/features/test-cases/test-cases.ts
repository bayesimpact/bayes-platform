import type {
  CreateTestCaseInputDto,
  TestCaseDatasetOutputDto,
} from "@bayes-platform/studio-contracts"

/** The reply of an agent being saved as a test case. */
export type TestCaseSource = {
  agentMessageId: string
  answer: string
  /** The report a person left on this reply, when it is saved from the feedback page. */
  feedback: string | null
}

/** Whether the agent should keep giving the answer, or stop giving it. */
type TestCaseVerdict = "good" | "bad"

/** Where the record goes: a dataset of the project, or a new one created with the record. */
type TestCaseDatasetTarget = { kind: "existing"; datasetId: string } | { kind: "new"; name: string }

/** What the person settles before anything is drafted. */
export type TestCaseJudgement = {
  verdict: TestCaseVerdict
  /**
   * What makes the answer good or bad, kept with the record so who reads the dataset knows why.
   * Required for a bad answer, whose expected answer is drafted from it; optional for a good one.
   */
  comment: string
  target: TestCaseDatasetTarget
}

/** The choice of the dataset list that creates a new dataset. */
export const NEW_DATASET = "new"

/** What the fields of the first step hold. */
export type JudgeFormValues = {
  verdict: TestCaseVerdict
  comment: string
  datasetId: string
  newDatasetName: string
}

/**
 * What the first step opens with: what the person settled before going back from the review, or
 * a start. A report from the feedback page says what went wrong, so it starts as a bad answer.
 */
export function judgeFormValuesOf(
  source: TestCaseSource,
  datasets: TestCaseDatasetOutputDto[],
  judgement: TestCaseJudgement | null,
): JudgeFormValues {
  if (judgement) {
    return {
      verdict: judgement.verdict,
      comment: judgement.comment,
      datasetId: judgement.target.kind === "existing" ? judgement.target.datasetId : NEW_DATASET,
      newDatasetName: judgement.target.kind === "new" ? judgement.target.name : "",
    }
  }
  return {
    verdict: source.feedback ? "bad" : "good",
    comment: source.feedback ?? "",
    datasetId: datasets[0]?.id ?? NEW_DATASET,
    newDatasetName: "",
  }
}

export function judgementOf(values: JudgeFormValues): TestCaseJudgement {
  return {
    verdict: values.verdict,
    comment: values.comment,
    target:
      values.datasetId === NEW_DATASET
        ? { kind: "new", name: values.newDatasetName }
        : { kind: "existing", datasetId: values.datasetId },
  }
}

/** The record the API saves, from the reply and what the person judged and reviewed. */
export function testCaseInputOf(
  source: TestCaseSource,
  judgement: TestCaseJudgement,
  reviewed: { input: string; expectedOutput: string },
): CreateTestCaseInputDto {
  const { target } = judgement
  return {
    datasetId: target.kind === "existing" ? target.datasetId : null,
    newDatasetName: target.kind === "new" ? target.name : null,
    input: reviewed.input,
    expectedOutput: reviewed.expectedOutput,
    comment: judgement.comment.trim() || null,
    agentMessageId: source.agentMessageId,
  }
}

/** The name of the dataset a record goes to, a dataset that left the list having none. */
export const existingDatasetNameOf = (
  datasetId: string,
  datasets: TestCaseDatasetOutputDto[],
): string => datasets.find((dataset) => dataset.id === datasetId)?.name ?? ""
