import { describe, expect, it } from "vitest"
import { NEW_DATASET } from "./schemas"
import {
  judgeFormValuesOf,
  judgementOf,
  type TestCaseJudgement,
  testCaseInputOf,
} from "./test-cases"

const REVIEWED = { input: "Which plan for five?", expectedOutput: "The Pro plan." }
const datasets = [
  { id: crypto.randomUUID(), name: "Regression set", recordCount: 2 },
  { id: crypto.randomUUID(), name: "Plans", recordCount: 0 },
]

const buildJudgement = (overrides: Partial<TestCaseJudgement> = {}): TestCaseJudgement => ({
  verdict: "good",
  comment: "",
  dataset: { id: datasets[1]?.id ?? null, name: "Plans" },
  ...overrides,
})

describe("judgeFormValuesOf", () => {
  it("starts on a good answer, in the first dataset, with no comment", () => {
    expect(judgeFormValuesOf(datasets, null)).toEqual({
      verdict: "good",
      comment: "",
      datasetId: datasets[0]?.id,
      newDatasetName: "",
    })
  })

  it("starts on a new dataset when there is none", () => {
    expect(judgeFormValuesOf([], null).datasetId).toBe(NEW_DATASET)
  })

  it("comes back to what the person settled", () => {
    const judgement = buildJudgement({ verdict: "bad", comment: "It gives no price" })
    expect(judgeFormValuesOf(datasets, judgement)).toEqual({
      verdict: "bad",
      comment: "It gives no price",
      datasetId: datasets[1]?.id,
      newDatasetName: "",
    })
    expect(
      judgeFormValuesOf(datasets, buildJudgement({ dataset: { id: null, name: "Refunds" } })),
    ).toMatchObject({ datasetId: NEW_DATASET, newDatasetName: "Refunds" })
  })

  it("goes to the first dataset when the one settled was deleted meanwhile", () => {
    expect(judgeFormValuesOf(datasets.slice(0, 1), buildJudgement()).datasetId).toBe(
      datasets[0]?.id,
    )
  })
})

describe("judgementOf", () => {
  it("names the dataset picked, or the one to create", () => {
    const values = judgeFormValuesOf(datasets, null)
    expect(judgementOf(values, datasets).dataset).toEqual({
      id: datasets[0]?.id,
      name: "Regression set",
    })
    expect(
      judgementOf({ ...values, datasetId: NEW_DATASET, newDatasetName: "Refunds" }, datasets)
        .dataset,
    ).toEqual({ id: null, name: "Refunds" })
  })
})

describe("testCaseInputOf", () => {
  it("sends the dataset picked, and a blank comment as none", () => {
    expect(testCaseInputOf(buildJudgement({ comment: "  " }), REVIEWED)).toEqual({
      ...REVIEWED,
      datasetId: datasets[1]?.id,
      newDatasetName: null,
      comment: null,
    })
  })

  it("sends the name of a dataset to create", () => {
    const judgement = buildJudgement({ dataset: { id: null, name: "Refunds" }, comment: "Clear." })
    expect(testCaseInputOf(judgement, REVIEWED)).toEqual({
      ...REVIEWED,
      datasetId: null,
      newDatasetName: "Refunds",
      comment: "Clear.",
    })
  })
})
