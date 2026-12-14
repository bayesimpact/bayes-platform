import { z } from "zod"

/** The periods the analytics offer: the last days up to today, or two days the person picks. */
const ANALYTICS_RANGES = ["last-7-days", "last-30-days", "custom"] as const

export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number]

/**
 * The period the analytics page covers, as its URL keeps it: a rolling window, or the two days
 * of a custom one, as `2026-11-03`. A value that does not fit falls back to the last 7 days.
 */
export const analyticsSearchSchema = z.object({
  range: z.enum(ANALYTICS_RANGES).default("last-7-days").catch("last-7-days"),
  /** The first day of a custom period. */
  from: z.iso.date().optional().catch(undefined),
  /** The last day of a custom period. */
  to: z.iso.date().optional().catch(undefined),
})

export type AnalyticsSearch = z.output<typeof analyticsSearchSchema>
