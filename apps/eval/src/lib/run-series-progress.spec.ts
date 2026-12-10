import { describe, expect, it } from "vitest"
import { hasSeriesProgressed } from "./run-series-progress"

const seriesOf = (
  status: "running" | "completed" | "cancelled",
  runStatuses: ("pending" | "running" | "completed" | "cancelled")[],
) => ({ status, runs: runStatuses.map((runStatus) => ({ status: runStatus })) })

describe("hasSeriesProgressed", () => {
  it("is false on the first read", () => {
    expect(hasSeriesProgressed(undefined, seriesOf("running", ["running"]))).toBe(false)
  })

  it("is false while no run completes", () => {
    expect(
      hasSeriesProgressed(
        seriesOf("running", ["completed", "running"]),
        seriesOf("running", ["completed", "running"]),
      ),
    ).toBe(false)
  })

  it("is true once a run completes", () => {
    expect(
      hasSeriesProgressed(
        seriesOf("running", ["completed", "running"]),
        seriesOf("running", ["completed", "completed"]),
      ),
    ).toBe(true)
  })

  it("is true once the series ends, even with no run completed", () => {
    expect(
      hasSeriesProgressed(
        seriesOf("running", ["running", "pending"]),
        seriesOf("cancelled", ["cancelled", "cancelled"]),
      ),
    ).toBe(true)
  })
})
