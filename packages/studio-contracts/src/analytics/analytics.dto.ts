import { z } from "zod"
import { queryNumberSchema } from "../common/query-number"

/** The permission that reads the analytics of an agent's conversations (see the catalog). */
export { AGENT_ANALYTICS_READ_PERMISSION } from "@bayes-platform/permissions"

/** The feature flag of a project whose agents show their analytics. */
export const PROJECT_ANALYTICS_FEATURE_FLAG = "project-analytics" as const

/** The period the analytics cover: two moments, in epoch milliseconds. */
export const analyticsRangeQuerySchema = z.strictObject({
  startAt: queryNumberSchema(z.number().int().min(0)),
  endAt: queryNumberSchema(z.number().int().min(0)),
})

export type AnalyticsRangeDto = z.output<typeof analyticsRangeQuerySchema>

/** The value of a metric on one day. The day is a UTC date, as `2026-11-03`. */
export const analyticsDailyPointOutputSchema = z.object({
  date: z.string(),
  value: z.number(),
})

export type AnalyticsDailyPointOutputDto = z.output<typeof analyticsDailyPointOutputSchema>

export const analyticsDailyPointsOutputSchema = z.array(analyticsDailyPointOutputSchema)

/** The conversations a category tagged on one day, or those no category did. */
export const analyticsCategoryDailyPointOutputSchema = z.object({
  date: z.string(),
  /** Absent for the conversations no category tagged, and for a category since deleted. */
  categoryId: z.string().optional(),
  categoryName: z.string(),
  value: z.number(),
  isUncategorized: z.boolean(),
})

export type AnalyticsCategoryDailyPointOutputDto = z.output<
  typeof analyticsCategoryDailyPointOutputSchema
>

export const analyticsCategoryDailyPointsOutputSchema = z.array(
  analyticsCategoryDailyPointOutputSchema,
)
