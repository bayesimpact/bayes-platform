import { describe, expect, it } from "vitest"
import type { AnalyticsCategoryDailyPoint } from "../project/analytics.models"
import { buildCategoryRanking, getRevisionByDate } from "./category-ranking"

function buildPoint(overrides: Partial<AnalyticsCategoryDailyPoint>): AnalyticsCategoryDailyPoint {
  return {
    date: "2026-05-10",
    agentId: "agent-1",
    agentName: "Helpful Assistant",
    categoryId: "support",
    categoryName: "Support",
    value: 1,
    isUncategorized: false,
    ...overrides,
  }
}

const DATES = ["2026-05-10", "2026-05-11"]

describe("buildCategoryRanking", () => {
  it("sorts categories by volume and keeps uncategorized apart", () => {
    const ranking = buildCategoryRanking({
      points: [
        buildPoint({ categoryId: "pricing", categoryName: "Pricing", value: 2 }),
        buildPoint({ categoryId: "support", categoryName: "Support", value: 5 }),
        buildPoint({ categoryId: undefined, categoryName: "", isUncategorized: true, value: 3 }),
      ],
      allDates: DATES,
      uncategorizedLabel: "Uncategorized",
    })

    expect(ranking.categories.map((row) => row.label)).toEqual(["Support", "Pricing"])
    expect(ranking.uncategorized?.label).toBe("Uncategorized")
    expect(ranking.total).toBe(10)
    expect(ranking.categories[0]?.share).toBe(0.5)
  })

  it("takes shares on the conversation total when given", () => {
    const ranking = buildCategoryRanking({
      points: [
        buildPoint({ categoryId: "support", categoryName: "Support", value: 6 }),
        buildPoint({ categoryId: "pricing", categoryName: "Pricing", value: 4 }),
      ],
      allDates: DATES,
      // Some conversations have both categories.
      conversationTotal: 8,
      uncategorizedLabel: "Uncategorized",
    })

    expect(ranking.categories.map((row) => row.share)).toEqual([0.75, 0.5])
  })

  it("zero-fills the daily series", () => {
    const ranking = buildCategoryRanking({
      points: [buildPoint({ value: 5 })],
      allDates: DATES,
      uncategorizedLabel: "Uncategorized",
    })

    expect(ranking.categories[0]?.dailySeries).toEqual([
      { date: "2026-05-10", value: 5 },
      { date: "2026-05-11", value: 0 },
    ])
  })

  it("attaches the changes to their category, one per day", () => {
    const ranking = buildCategoryRanking({
      points: [
        buildPoint({ categoryId: "support", categoryName: "Support" }),
        buildPoint({ categoryId: "pricing", categoryName: "Pricing" }),
        buildPoint({ categoryId: undefined, categoryName: "", isUncategorized: true }),
      ],
      allDates: DATES,
      uncategorizedLabel: "Uncategorized",
      categoryChanges: [
        {
          categoryId: "support",
          date: "2026-05-11",
          changedAt: 2,
          revision: 4,
          nameChanged: true,
          descriptionChanged: false,
        },
        {
          categoryId: "support",
          date: "2026-05-11",
          changedAt: 3,
          revision: 5,
          nameChanged: false,
          descriptionChanged: true,
        },
        {
          categoryId: "support",
          date: "2026-05-10",
          changedAt: 1,
          revision: 3,
          nameChanged: false,
          descriptionChanged: true,
        },
        // A changed category without a conversation in the period has no row, but still counts.
        {
          categoryId: "billing",
          date: "2026-05-10",
          changedAt: 1,
          revision: 2,
          nameChanged: true,
          descriptionChanged: false,
        },
      ],
    })

    const rowsByLabel = new Map(ranking.categories.map((row) => [row.label, row]))
    expect(rowsByLabel.get("Support")?.changes).toEqual([
      {
        date: "2026-05-10",
        revision: 3,
        previousRevision: 2,
        nameChanged: false,
        descriptionChanged: true,
      },
      {
        date: "2026-05-11",
        revision: 5,
        previousRevision: 3,
        nameChanged: true,
        descriptionChanged: true,
      },
    ])
    expect(rowsByLabel.get("Pricing")?.changes).toEqual([])
    expect(ranking.uncategorized?.changes).toEqual([])
    expect(ranking.changedCategoryCount).toBe(2)
  })

  it("gives the version of each day of a category that changed", () => {
    const ranking = buildCategoryRanking({
      points: [
        buildPoint({ categoryId: "support", categoryName: "Support" }),
        buildPoint({ categoryId: "pricing", categoryName: "Pricing" }),
      ],
      allDates: ["2026-05-10", "2026-05-11", "2026-05-12"],
      uncategorizedLabel: "Uncategorized",
      categoryChanges: [
        {
          categoryId: "support",
          date: "2026-05-11",
          changedAt: 1,
          revision: 3,
          nameChanged: false,
          descriptionChanged: true,
        },
      ],
    })
    const rowsByLabel = new Map(ranking.categories.map((row) => [row.label, row]))

    expect([...getRevisionByDate(rowsByLabel.get("Support")!)]).toEqual([
      ["2026-05-10", 2],
      ["2026-05-11", 3],
      ["2026-05-12", 3],
    ])
    // Without a change, the period does not tell the version.
    expect(getRevisionByDate(rowsByLabel.get("Pricing")!).size).toBe(0)
  })
})
