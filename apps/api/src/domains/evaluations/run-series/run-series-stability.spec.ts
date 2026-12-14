import { figuresOf, median, runSeriesStatusOf } from "./run-series-stability"

describe("median", () => {
  it("takes the middle value of an odd count", () => expect(median([3, 1, 2])).toBe(2))
  it("takes the mean of the two middle values of an even count", () =>
    expect(median([1, 2, 3, 4])).toBe(2.5))
  it("is null on no value", () => expect(median([])).toBeNull())
})

describe("runSeriesStatusOf", () => {
  it("is running while one run is pending or running", () => {
    expect(runSeriesStatusOf(["completed", "running"])).toBe("running")
    expect(runSeriesStatusOf(["failed", "pending"])).toBe("running")
  })
  it("is failed when one failed", () =>
    expect(runSeriesStatusOf(["failed", "cancelled", "completed"])).toBe("failed"))
  it("is cancelled when one was cancelled", () =>
    expect(runSeriesStatusOf(["cancelled", "completed"])).toBe("cancelled"))
  it("is completed when all completed", () =>
    expect(runSeriesStatusOf(["completed", "completed"])).toBe("completed"))
})

describe("figuresOf", () => {
  it("computes the figures", () =>
    expect(figuresOf([1, 2, 6])).toEqual({ average: 3, median: 2, min: 1, max: 6 }))
  it("is null on no value", () =>
    expect(figuresOf([])).toEqual({ average: null, median: null, min: null, max: null }))
})
