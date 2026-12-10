import {
  type ExtractionRunRecordLike,
  extractionStabilityOf,
} from "./extraction-run-series-stability"

function record(
  id: string,
  fields: Record<string, unknown>,
  status: ExtractionRunRecordLike["status"] = "match",
): ExtractionRunRecordLike {
  return {
    evaluationExtractionDatasetRecordId: id,
    status,
    comparison: Object.fromEntries(
      Object.entries(fields).map(([name, agentValue]) => [name, { agentValue }]),
    ),
  }
}

const run = (position: number, records: ExtractionRunRecordLike[]) => ({
  runId: `run-${position}`,
  position,
  records,
})

describe("extractionStabilityOf", () => {
  it("marks identical results as stable", () => {
    const result = extractionStabilityOf({
      datasetRecordIds: ["a"],
      scoredKeys: ["title"],
      runs: [1, 2, 3].map((position) => run(position, [record("a", { title: "x" })])),
    })
    expect(result.stableRecords).toBe(1)
    expect(result.rows[0]).toMatchObject({ isStable: true, perfectMatches: 3, varyingFields: [] })
  })

  it("lists a scored field that varies and marks the row unstable", () => {
    const result = extractionStabilityOf({
      datasetRecordIds: ["a"],
      scoredKeys: ["title"],
      runs: [
        run(1, [record("a", { title: "x" })]),
        run(2, [record("a", { title: "x" })]),
        run(3, [record("a", { title: "y" })]),
      ],
    })
    expect(result.rows[0]).toMatchObject({ varyingFields: ["title"], isStable: false })
  })

  it("ignores a field that is not scored", () => {
    const result = extractionStabilityOf({
      datasetRecordIds: ["a"],
      scoredKeys: ["title"],
      runs: [
        run(1, [record("a", { title: "x", fyi: 1 })]),
        run(2, [record("a", { title: "x", fyi: 2 })]),
      ],
    })
    expect(result.rows[0]).toMatchObject({ varyingFields: [], isStable: true })
  })

  it("sorts errors first, then fewest perfect matches", () => {
    const result = extractionStabilityOf({
      datasetRecordIds: ["ok", "bad", "err"],
      scoredKeys: ["title"],
      runs: [
        run(1, [
          record("ok", { title: "x" }),
          record("bad", { title: "x" }, "mismatch"),
          record("err", {}, "error"),
        ]),
        run(2, [
          record("ok", { title: "x" }),
          record("bad", { title: "x" }, "mismatch"),
          record("err", { title: "x" }),
        ]),
      ],
    })
    expect(result.rows.map((row) => row.key)).toEqual(["err", "bad", "ok"])
  })

  it("has no verdict below two completed runs", () => {
    const result = extractionStabilityOf({
      datasetRecordIds: ["a"],
      scoredKeys: ["title"],
      runs: [run(1, [record("a", { title: "x" })])],
    })
    expect(result.stableRecords).toBeNull()
    expect(result.rows[0]?.isStable).toBeNull()
  })

  it("is unstable when a record is missing from one run", () => {
    const result = extractionStabilityOf({
      datasetRecordIds: ["a"],
      scoredKeys: ["title"],
      runs: [run(1, [record("a", { title: "x" })]), run(2, [])],
    })
    expect(result.rows[0]).toMatchObject({ isStable: false })
  })

  it("is unstable when a record is still running in one run", () => {
    const result = extractionStabilityOf({
      datasetRecordIds: ["a"],
      scoredKeys: ["title"],
      runs: [
        run(1, [record("a", { title: "x" })]),
        run(2, [record("a", { title: "x" }, "running")]),
      ],
    })
    expect(result.rows[0]).toMatchObject({ isStable: false })
  })

  it("counts an error and marks the row unstable", () => {
    const result = extractionStabilityOf({
      datasetRecordIds: ["a"],
      scoredKeys: ["title"],
      runs: [run(1, [record("a", { title: "x" })]), run(2, [record("a", { title: "x" }, "error")])],
    })
    expect(result.rows[0]).toMatchObject({ errors: 1, isStable: false })
  })
})
