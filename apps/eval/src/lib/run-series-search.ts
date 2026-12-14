import { z } from "zod"

/**
 * The search params of a series' page, for an agent of any type: the page of its records, counted
 * from 0, and the key of the record whose sheet is open.
 */
export const runSeriesSearchSchema = z.object({
  page: z.number().int().min(0).optional().catch(undefined),
  record: z.string().min(1).optional().catch(undefined),
})

export type RunSeriesSearch = z.output<typeof runSeriesSearchSchema>
