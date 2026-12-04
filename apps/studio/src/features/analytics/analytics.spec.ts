import { describe, expect, it } from "vitest"
import { axisTicksOf, buildCategoryRanking, dayLabelOf, meanOf, sumOf } from "./analytics"
import { layoutChart } from "./chart-layout"
import { boundsOf, daysOf, periodOf } from "./date-range"

describe("sumOf and meanOf", () => {
  const points = [
    { date: "2026-11-01", value: 4 },
    { date: "2026-11-02", value: 0 },
    { date: "2026-11-03", value: 5 },
  ]

  it("sums a metric and takes its mean over the days", () => {
    expect(sumOf(points)).toBe(9)
    expect(meanOf(points)).toBe(3)
  })

  it("reads a period with no day as 0", () => {
    expect(sumOf([])).toBe(0)
    expect(meanOf([])).toBe(0)
  })
})

describe("dayLabelOf", () => {
  it("reads the day in UTC, whatever the time zone, with its year when asked", () => {
    expect(dayLabelOf("2026-11-03", "en")).toBe("Nov 3")
    expect(dayLabelOf("2026-11-03", "en", { hasYear: true })).toBe("Nov 3, 2026")
    expect(dayLabelOf("2026-01-01", "fr")).toBe("1 janv.")
  })

  it("keeps a text that is no day as it is", () => {
    expect(dayLabelOf("soon", "en")).toBe("soon")
  })
})

describe("axisTicksOf", () => {
  it("ends on a round number at or above the highest value", () => {
    expect(axisTicksOf(12)).toEqual([0, 5, 10, 15])
    expect(axisTicksOf(87)).toEqual([0, 50, 100])
    expect(axisTicksOf(400)).toEqual([0, 100, 200, 300, 400])
  })

  it("takes decimal steps for a small average, without drift", () => {
    expect(axisTicksOf(0.7)).toEqual([0, 0.2, 0.4, 0.6, 0.8])
    expect(axisTicksOf(2.5)).toEqual([0, 1, 2, 3])
  })

  it("never splits a whole thing", () => {
    expect(axisTicksOf(2, { isWhole: true })).toEqual([0, 1, 2])
    expect(axisTicksOf(1, { isWhole: true })).toEqual([0, 1])
  })

  it("keeps an axis for a period with no value", () => {
    expect(axisTicksOf(0, { isWhole: true })).toEqual([0, 1])
  })
})

describe("buildCategoryRanking", () => {
  const allDates = ["2026-11-01", "2026-11-02"]
  const point = (overrides: {
    date?: string
    categoryId?: string
    categoryName?: string
    value: number
    isUncategorized?: boolean
  }) => ({
    date: "2026-11-01",
    categoryName: "Pricing",
    isUncategorized: false,
    ...overrides,
  })

  it("ranks the categories by their conversations, then by name", () => {
    const ranking = buildCategoryRanking({
      points: [
        point({ categoryName: "Support", value: 2 }),
        point({ categoryName: "Pricing", value: 2 }),
        point({ categoryName: "Product", value: 5 }),
      ],
      allDates,
      conversationTotal: 10,
    })
    expect(ranking.categories.map((row) => row.name)).toEqual(["Product", "Pricing", "Support"])
    expect(ranking.uncategorized).toBeNull()
  })

  it("takes the shares on the conversations of the period, and fills the days with none", () => {
    const ranking = buildCategoryRanking({
      points: [
        point({ value: 3 }),
        point({ date: "2026-11-02", value: 3 }),
        point({ categoryName: "", value: 4, isUncategorized: true }),
      ],
      allDates,
      conversationTotal: 8,
    })
    expect(ranking.categories).toEqual([
      {
        key: "Pricing",
        name: "Pricing",
        total: 6,
        share: 0.75,
        dailySeries: [
          { date: "2026-11-01", value: 3 },
          { date: "2026-11-02", value: 3 },
        ],
      },
    ])
    expect(ranking.uncategorized).toMatchObject({
      name: null,
      total: 4,
      share: 0.5,
      dailySeries: [
        { date: "2026-11-01", value: 4 },
        { date: "2026-11-02", value: 0 },
      ],
    })
  })

  it("tells two categories of one name apart by their id", () => {
    const ranking = buildCategoryRanking({
      points: [point({ categoryId: "a", value: 1 }), point({ categoryId: "b", value: 2 })],
      allDates,
      conversationTotal: 0,
    })
    expect(ranking.categories.map((row) => row.total)).toEqual([2, 1])
    // With no conversation counted, the shares are taken on the categories' own counts.
    expect(ranking.categories.map((row) => row.share)).toEqual([2 / 3, 1 / 3])
  })
})

describe("the period of the analytics", () => {
  // The afternoon of 15 November 2026, in the time zone of the tests.
  const now = new Date(2026, 10, 15, 16, 30)
  const search = (overrides: object = {}) => ({
    range: "last-7-days" as const,
    from: undefined,
    to: undefined,
    ...overrides,
  })

  it("covers the last 7 days, today included", () => {
    expect(daysOf(search(), now)).toEqual({ from: "2026-11-09", to: "2026-11-15" })
  })

  it("covers the last 30 days, across a month", () => {
    expect(daysOf(search({ range: "last-30-days" }), now)).toEqual({
      from: "2026-10-17",
      to: "2026-11-15",
    })
  })

  it("covers the two days of a custom period", () => {
    const custom = search({ range: "custom", from: "2026-11-01", to: "2026-11-03" })
    expect(daysOf(custom, now)).toEqual({ from: "2026-11-01", to: "2026-11-03" })
    expect(boundsOf(custom, now)).toEqual({
      startAt: new Date(2026, 10, 1).getTime(),
      endAt: new Date(2026, 10, 3, 23, 59, 59, 999).getTime(),
    })
  })

  it("reads a custom period with a day missing, or upside down, as the last 7 days", () => {
    const last7Days = { from: "2026-11-09", to: "2026-11-15" }
    expect(daysOf(search({ range: "custom", from: "2026-11-01" }), now)).toEqual(last7Days)
    expect(daysOf(search({ range: "custom", from: "2026-11-05", to: "2026-11-01" }), now)).toEqual(
      last7Days,
    )
  })

  it("gives the page the period, today and what the API is asked", () => {
    expect(periodOf(search(), now)).toEqual({
      range: "last-7-days",
      days: { from: "2026-11-09", to: "2026-11-15" },
      today: "2026-11-15",
      bounds: {
        startAt: new Date(2026, 10, 9).getTime(),
        endAt: new Date(2026, 10, 15, 23, 59, 59, 999).getTime(),
      },
    })
  })
})

describe("layoutChart", () => {
  const points = Array.from({ length: 30 }, (_, index) => ({
    date: `2026-11-${String(index + 1).padStart(2, "0")}`,
    value: index === 0 ? 0 : index,
  }))

  it("draws no bar for a day with no value, and one per other day", () => {
    const layout = layoutChart({ points, width: 600, height: 260, isWhole: true })
    expect(layout.bars).toHaveLength(30)
    expect(layout.bars[0]?.path).toBeNull()
    expect(layout.bars[1]?.path).toMatch(/^M/)
  })

  it("labels only the days that have the room, and keeps the plot inside the drawing", () => {
    const layout = layoutChart({ points, width: 600, height: 260, isWhole: true })
    const labelled = layout.bars.filter((bar) => bar.hasLabel)
    expect(labelled.length).toBeLessThan(layout.bars.length)
    expect(labelled.length).toBeGreaterThan(1)
    expect(layout.plot.right).toBeLessThanOrEqual(600)
    expect(layout.ticks.at(-1)?.y).toBe(layout.plot.top)
    expect(layout.ticks[0]?.y).toBe(layout.plot.bottom)
  })

  it("falls back to a width of its own before the chart is measured", () => {
    const layout = layoutChart({ points: points.slice(0, 7), width: 0, height: 260, isWhole: true })
    expect(layout.width).toBeGreaterThan(0)
    // Seven days have the room for a label each.
    expect(layout.bars.every((bar) => bar.hasLabel)).toBe(true)
  })
})
