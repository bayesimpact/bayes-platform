import type {
  AnalyticsCategoryDailyPointOutputDto,
  AnalyticsDailyPointOutputDto,
} from "@bayes-platform/studio-contracts"

/** Above this share of empty sessions, the note becomes a warning about the integration. */
export const EMPTY_SESSION_WARNING_RATIO = 0.5

/** The sum of a metric over the period. */
export const sumOf = (points: AnalyticsDailyPointOutputDto[]): number =>
  points.reduce((sum, point) => sum + point.value, 0)

/** The mean of a daily metric over the period, 0 for a period with no day. */
export const meanOf = (points: AnalyticsDailyPointOutputDto[]): number =>
  points.length === 0 ? 0 : sumOf(points) / points.length

/** A day of the analytics (`2026-11-03`, a UTC date) as a moment, for `Intl` to read in UTC. */
const dayMomentOf = (date: string): number => new Date(`${date}T00:00:00Z`).getTime()

/** A day of the analytics as a short text, such as "Nov 3", with its year when asked. */
export function dayLabelOf(date: string, locale: string, options?: { hasYear: boolean }): string {
  const moment = dayMomentOf(date)
  if (Number.isNaN(moment)) return date
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: options?.hasYear ? "numeric" : undefined,
    timeZone: "UTC",
  }).format(moment)
}

/**
 * The marks of a chart's value axis: from 0 up to a round number at or above the highest value,
 * in steps of 1, 2 or 5 times a power of ten, about four of them. A metric that counts whole
 * things never gets a step under 1.
 */
export function axisTicksOf(highest: number, options?: { isWhole: boolean }): number[] {
  const top = highest > 0 ? highest : 1
  const rough = top / 4
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const unit = rough / magnitude
  const round = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10
  const step = options?.isWhole ? Math.max(1, round * magnitude) : round * magnitude
  const count = Math.ceil(top / step)
  // Rounded to the step's own precision: sums of decimals drift (0.1 + 0.2).
  const precision = Math.max(0, -Math.floor(Math.log10(step)))
  return Array.from({ length: count + 1 }, (_, index) => Number((index * step).toFixed(precision)))
}

export type CategoryRankingRow = {
  key: string
  /** The category's name, or `null` for the conversations no category tagged. */
  name: string | null
  total: number
  /** Share of the conversations of the period, between 0 and 1. */
  share: number
  /** One point per day of the period, with 0 for a day without any. */
  dailySeries: AnalyticsDailyPointOutputDto[]
}

export type CategoryRanking = {
  /** The categories, the one that tagged the most conversations first. */
  categories: CategoryRankingRow[]
  /** The conversations no category tagged, when there are some. */
  uncategorized: CategoryRankingRow | null
}

const UNCATEGORIZED_KEY = "__uncategorized__"

/**
 * The categories of a period ranked by the conversations each tagged, with the conversations no
 * category tagged apart. A conversation can have several categories, so a share is taken on the
 * conversations of the period, not on the sum of the categories' counts.
 */
export function buildCategoryRanking({
  points,
  allDates,
  conversationTotal,
}: {
  points: AnalyticsCategoryDailyPointOutputDto[]
  /** Every day of the period, in order. */
  allDates: string[]
  conversationTotal: number
}): CategoryRanking {
  const rowsByKey = new Map<string, { name: string | null; valuesByDate: Map<string, number> }>()
  for (const point of points) {
    const key = point.isUncategorized ? UNCATEGORIZED_KEY : (point.categoryId ?? point.categoryName)
    const row = rowsByKey.get(key) ?? {
      name: point.isUncategorized ? null : point.categoryName,
      valuesByDate: new Map<string, number>(),
    }
    row.valuesByDate.set(point.date, (row.valuesByDate.get(point.date) ?? 0) + point.value)
    rowsByKey.set(key, row)
  }
  const countTotal = points.reduce((sum, point) => sum + point.value, 0)
  const total = conversationTotal > 0 ? conversationTotal : countTotal
  const rows = [...rowsByKey.entries()].map(([key, row]): CategoryRankingRow => {
    const rowTotal = [...row.valuesByDate.values()].reduce((sum, value) => sum + value, 0)
    return {
      key,
      name: row.name,
      total: rowTotal,
      share: total === 0 ? 0 : rowTotal / total,
      dailySeries: allDates.map((date) => ({ date, value: row.valuesByDate.get(date) ?? 0 })),
    }
  })
  return {
    categories: rows
      .filter((row) => row.name !== null)
      .sort(
        (first, second) =>
          second.total - first.total || (first.name ?? "").localeCompare(second.name ?? ""),
      ),
    uncategorized: rows.find((row) => row.name === null) ?? null,
  }
}
