import { z } from "zod"
import { queryNumberSchema } from "../common/query.dto"

/** The fewest runs in a series: one run alone is a run, not a series. */
export const RUN_SERIES_MIN_REPETITIONS = 2

/** The most runs in a series. */
export const RUN_SERIES_MAX_REPETITIONS = 10

/** How many rows of the stability of a series the app asks in one page. */
export const RUN_SERIES_ROWS_PAGE_SIZE = 50

/** How many times a series starts the same run. */
export const runSeriesRepetitionsSchema = z
  .number()
  .int()
  .min(RUN_SERIES_MIN_REPETITIONS)
  .max(RUN_SERIES_MAX_REPETITIONS)

/** How many of the first records of the dataset every run of a series asks: `null` for all. */
export const runSeriesRecordLimitSchema = z.number().int().min(1).nullable()

/**
 * Where a series stands, from its runs: running while one of them waits or runs; once none does,
 * failed when one failed, else cancelled when one was cancelled, else completed.
 */
export const runSeriesStatusSchema = z.enum(["running", "completed", "failed", "cancelled"])

export type RunSeriesStatusDto = z.output<typeof runSeriesStatusSchema>

/** The figures of a series over one value of each completed run: none without a value. */
export const runSeriesFiguresSchema = z.object({
  average: z.number().nullable(),
  median: z.number().nullable(),
  min: z.number().nullable(),
  max: z.number().nullable(),
})

export type RunSeriesFiguresDto = z.output<typeof runSeriesFiguresSchema>

/** The version of the agent every run of a series asks: the app reads its revision alone. */
export const runSeriesAgentSettingsSchema = z.object({ revision: z.number() })

/** A page of the rows of the stability of a series: `page` counts from 0. */
export const runSeriesRowsQuerySchema = z.strictObject({
  page: queryNumberSchema(z.number().int().min(0)),
  limit: queryNumberSchema(z.number().int().min(1).max(100)),
})

/** One row of the stability of a series, as a route takes it: its key. */
export const runSeriesRecordQuerySchema = z.strictObject({
  key: z.string().min(1),
})
