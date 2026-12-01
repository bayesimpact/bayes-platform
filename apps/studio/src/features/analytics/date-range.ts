import type { AnalyticsRangeDto } from "@bayes-platform/studio-contracts"
import type { AnalyticsRange, AnalyticsSearch } from "./schemas"

/** How many days each rolling period covers, today included. */
const ROLLING_DAYS = { "last-7-days": 7, "last-30-days": 30 } as const

/** A day as a date field holds it (`2026-11-03`), in the person's time zone. */
function dayInputOf(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}

/** The midnight that opens a day written as `2026-11-03`, in the person's time zone. */
function startOfDay(day: string): Date {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number)
  return new Date(year, month - 1, date)
}

/** The last millisecond of the day a date falls on, in the person's time zone. */
const endOfDay = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999).getTime()

/** The two days a period runs between, both included, as date fields hold them. */
export function daysOf(search: AnalyticsSearch, today: Date): { from: string; to: string } {
  // A custom period with a day missing, or that ends before it starts, reads as the last 7 days.
  if (search.range === "custom" && search.from && search.to && search.from <= search.to) {
    return { from: search.from, to: search.to }
  }
  const dayCount = search.range === "last-30-days" ? ROLLING_DAYS[search.range] : 7
  const first = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (dayCount - 1))
  return { from: dayInputOf(first), to: dayInputOf(today) }
}

/**
 * The period the API is asked: from the midnight that opens its first day to the end of its
 * last, in the person's time zone, as the Studio of apps/web asks it.
 */
export function boundsOf(search: AnalyticsSearch, today: Date): AnalyticsRangeDto {
  const { from, to } = daysOf(search, today)
  return { startAt: startOfDay(from).getTime(), endAt: endOfDay(startOfDay(to)) }
}

/** A period of the analytics, as the page shows it and as the API is asked. */
export type AnalyticsPeriod = {
  range: AnalyticsRange
  /** The two days the period runs between, both included, as date fields hold them. */
  days: { from: string; to: string }
  /** Today, as a date field holds it. */
  today: string
  bounds: AnalyticsRangeDto
}

/** The period a search asks for, read from a moment of today. */
export function periodOf(search: AnalyticsSearch, now: Date): AnalyticsPeriod {
  return {
    range: search.range,
    days: daysOf(search, now),
    today: dayInputOf(now),
    bounds: boundsOf(search, now),
  }
}
