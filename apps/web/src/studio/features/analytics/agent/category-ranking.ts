import type {
  AnalyticsCategoryChange,
  AnalyticsCategoryDailyPoint,
  AnalyticsDailyPoint,
} from "../project/analytics.models"

/** What changed on a category on one day of the period. */
export type CategoryRankingChange = {
  date: string
  /** The version of the category at the end of that day. */
  revision: number
  /** The version of the category at the start of that day. */
  previousRevision: number
  nameChanged: boolean
  descriptionChanged: boolean
}

export type CategoryRankingRow = {
  key: string
  label: string
  isUncategorized: boolean
  total: number
  /** Share of the conversations of the period, between 0 and 1. */
  share: number
  /** One point per date of the period, zero-filled. */
  dailySeries: AnalyticsDailyPoint[]
  /** The days of the period the name or the description changed, the oldest first. */
  changes: CategoryRankingChange[]
}

export type CategoryRanking = {
  categories: CategoryRankingRow[]
  uncategorized: CategoryRankingRow | null
  total: number
  /**
   * Categories changed during the period, with or without conversations. A change moves
   * conversations between categories, so it matters to the reading of every row.
   */
  changedCategoryCount: number
}

/**
 * The version of the category at the end of each day of the period, for a category that changed
 * during it: a change made the version just before it, so the days before the first change are
 * known too. Empty for a category without a change, whose version the period does not tell.
 */
export function getRevisionByDate(row: CategoryRankingRow): Map<string, number> {
  const revisionByDate = new Map<string, number>()
  const [firstChange] = row.changes
  if (!firstChange) return revisionByDate
  const revisionOfChangeDay = new Map(row.changes.map((change) => [change.date, change.revision]))
  let revision = firstChange.previousRevision
  for (const point of row.dailySeries) {
    revision = revisionOfChangeDay.get(point.date) ?? revision
    revisionByDate.set(point.date, revision)
  }
  return revisionByDate
}

/** The changes of each category, one per day: several changes on a day are merged. */
function groupChangesByCategory(
  categoryChanges: AnalyticsCategoryChange[],
): Map<string, CategoryRankingChange[]> {
  const changesByCategory = new Map<string, Map<string, CategoryRankingChange>>()
  for (const change of categoryChanges) {
    let changesByDate = changesByCategory.get(change.categoryId)
    if (!changesByDate) {
      changesByDate = new Map()
      changesByCategory.set(change.categoryId, changesByDate)
    }
    const dayChange = changesByDate.get(change.date)
    changesByDate.set(change.date, {
      date: change.date,
      revision: Math.max(change.revision, dayChange?.revision ?? 0),
      previousRevision: Math.min(
        change.revision - 1,
        dayChange?.previousRevision ?? Number.POSITIVE_INFINITY,
      ),
      nameChanged: change.nameChanged || (dayChange?.nameChanged ?? false),
      descriptionChanged: change.descriptionChanged || (dayChange?.descriptionChanged ?? false),
    })
  }
  return new Map(
    Array.from(changesByCategory.entries()).map(([categoryId, changesByDate]) => [
      categoryId,
      Array.from(changesByDate.values()).sort((firstChange, secondChange) =>
        firstChange.date.localeCompare(secondChange.date),
      ),
    ]),
  )
}

function getCategoryKey(point: AnalyticsCategoryDailyPoint): string {
  if (point.isUncategorized) {
    return "__uncategorized__"
  }
  return point.categoryId ?? point.categoryName
}

export function buildCategoryRanking({
  points,
  allDates,
  conversationTotal,
  uncategorizedLabel,
  categoryChanges = [],
}: {
  points: AnalyticsCategoryDailyPoint[]
  allDates: string[]
  categoryChanges?: AnalyticsCategoryChange[]
  /**
   * Conversations of the period. A conversation can have several categories, so
   * shares are taken on it rather than on the sum of category counts.
   */
  conversationTotal?: number
  uncategorizedLabel: string
}): CategoryRanking {
  const rowsByKey = new Map<
    string,
    { label: string; isUncategorized: boolean; valuesByDate: Map<string, number> }
  >()
  for (const point of points) {
    const key = getCategoryKey(point)
    let row = rowsByKey.get(key)
    if (!row) {
      row = {
        label: point.isUncategorized ? uncategorizedLabel : point.categoryName,
        isUncategorized: point.isUncategorized,
        valuesByDate: new Map(),
      }
      rowsByKey.set(key, row)
    }
    row.valuesByDate.set(point.date, (row.valuesByDate.get(point.date) ?? 0) + point.value)
  }

  const categoryCountTotal = points.reduce((sum, point) => sum + point.value, 0)
  const total = conversationTotal && conversationTotal > 0 ? conversationTotal : categoryCountTotal

  const changesByCategory = groupChangesByCategory(categoryChanges)

  const rows: CategoryRankingRow[] = Array.from(rowsByKey.entries()).map(([key, row]) => {
    const rowTotal = Array.from(row.valuesByDate.values()).reduce((sum, value) => sum + value, 0)
    return {
      key,
      label: row.label,
      isUncategorized: row.isUncategorized,
      total: rowTotal,
      share: total === 0 ? 0 : rowTotal / total,
      dailySeries: allDates.map((date) => ({ date, value: row.valuesByDate.get(date) ?? 0 })),
      changes: row.isUncategorized ? [] : (changesByCategory.get(key) ?? []),
    }
  })

  const categories = rows
    .filter((row) => !row.isUncategorized)
    .sort(
      (firstRow, secondRow) =>
        secondRow.total - firstRow.total || firstRow.label.localeCompare(secondRow.label),
    )

  return {
    categories,
    uncategorized: rows.find((row) => row.isUncategorized) ?? null,
    total,
    changedCategoryCount: changesByCategory.size,
  }
}
