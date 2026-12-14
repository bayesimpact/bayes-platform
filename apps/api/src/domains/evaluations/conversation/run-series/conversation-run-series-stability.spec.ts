import { createHash } from "node:crypto"
import {
  type ConversationRunRecordLike,
  conversationStabilityOf,
} from "./conversation-run-series-stability"

function record(
  id: string | null,
  score: number | null,
  overrides: Partial<ConversationRunRecordLike> = {},
): ConversationRunRecordLike {
  return {
    evaluationConversationDatasetRecordId: id,
    input: `input ${id}`,
    expectedOutput: `expected ${id}`,
    status: score === null ? "error" : "graded",
    score,
    ...overrides,
  }
}

const run = (position: number, records: ConversationRunRecordLike[]) => ({
  runId: `run-${position}`,
  position,
  records,
})

describe("conversationStabilityOf", () => {
  it("marks equal scores as stable", () => {
    const result = conversationStabilityOf({
      datasetRecordIds: ["a"],
      runs: [1, 2, 3].map((position) => run(position, [record("a", 4)])),
    })
    expect(result.stableRecords).toBe(1)
    expect(result.totalRecords).toBe(1)
    expect(result.rows[0]).toMatchObject({ isStable: true, spread: 0, median: 4, errors: 0 })
  })

  it("marks varying scores as unstable and sorts them before stable rows", () => {
    const scoresByRun: [number, number][] = [
      [4, 5],
      [4, 2],
      [4, 4],
    ]
    const result = conversationStabilityOf({
      datasetRecordIds: ["stable", "varying"],
      runs: scoresByRun.map(([stable, varying], index) =>
        run(index + 1, [record("stable", stable), record("varying", varying)]),
      ),
    })
    expect(result.rows.map((row) => row.key)).toEqual(["varying", "stable"])
    expect(result.rows[0]).toMatchObject({ isStable: false, spread: 3, median: 4 })
    expect(result.stableRecords).toBe(1)
  })

  it("counts errors, makes the row unstable and sorts it first", () => {
    const result = conversationStabilityOf({
      datasetRecordIds: ["a", "b"],
      runs: [run(1, [record("a", 1), record("b", 4)]), run(2, [record("a", 5), record("b", null)])],
    })
    expect(result.rows[0]).toMatchObject({ key: "b", errors: 1, isStable: false })
  })

  it("is unstable when a run lacks the record", () => {
    const result = conversationStabilityOf({
      datasetRecordIds: ["a", "b"],
      runs: [run(1, [record("a", 4), record("b", 4)]), run(2, [record("a", 4)])],
    })
    const row = result.rows.find((candidate) => candidate.key === "b")
    expect(row).toMatchObject({ isStable: false })
    expect(row?.scores[1]).toMatchObject({ status: null, score: null })
  })

  it("merges records of a deleted dataset record by what they asked", () => {
    const result = conversationStabilityOf({
      datasetRecordIds: [],
      runs: [run(1, [record(null, 3, { input: "q" })]), run(2, [record(null, 3, { input: "q" })])],
    })
    expect(result.rows).toHaveLength(1)
    expect(result.rows[0]?.key).toMatch(/^deleted:0:/)
    expect(result.rows[0]?.isStable).toBe(true)
  })

  it("keys a deleted record by a hash of what it asked, whatever the length of its texts", () => {
    const longInput = "A long question. ".repeat(500)
    const result = conversationStabilityOf({
      datasetRecordIds: [],
      runs: [run(1, [record(null, 3, { input: longInput, expectedOutput: "An answer" })])],
    })
    const hash = createHash("sha256")
      .update(JSON.stringify([longInput, "An answer"]))
      .digest("hex")
    expect(result.rows[0]?.key).toBe(`deleted:0:${hash}`)
  })

  it("keeps apart two deleted records asked the same in one run", () => {
    const twice = [record(null, 3, { input: "q" }), record(null, 3, { input: "q" })]
    const result = conversationStabilityOf({
      datasetRecordIds: [],
      runs: [run(1, twice), run(2, twice)],
    })
    expect(result.rows.map((row) => row.key.slice(0, 10))).toEqual(["deleted:0:", "deleted:1:"])
  })

  it("has no verdict below two completed runs", () => {
    const result = conversationStabilityOf({
      datasetRecordIds: ["a"],
      runs: [run(1, [record("a", 4)])],
    })
    expect(result.stableRecords).toBeNull()
    expect(result.rows[0]).toMatchObject({ isStable: null, median: 4 })
  })

  it("is unstable when a completed run holds a cancelled record", () => {
    const result = conversationStabilityOf({
      datasetRecordIds: ["a"],
      runs: [
        run(1, [record("a", 4)]),
        run(2, [record("a", 4)]),
        run(3, [record("a", null, { status: "cancelled" })]),
      ],
    })
    expect(result.rows[0]).toMatchObject({ isStable: false, spread: 0 })
  })

  it("sorts a row without any graded score after rows with a spread at equal errors", () => {
    const result = conversationStabilityOf({
      datasetRecordIds: ["none", "some"],
      runs: [
        run(1, [record("none", null), record("some", null)]),
        run(2, [record("none", null), record("some", null)]),
        run(3, [record("none", null, { status: "cancelled" }), record("some", 3)]),
      ],
    })
    expect(result.rows.map((row) => row.key)).toEqual(["some", "none"])
    expect(result.rows.map((row) => row.errors)).toEqual([2, 2])
    expect(result.rows[1]?.spread).toBeNull()
  })
})
