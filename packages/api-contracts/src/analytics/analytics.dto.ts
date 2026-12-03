import type { TimeType } from "../generic"

export type AnalyticsDateRangeRequestDto = {
  startAt: TimeType
  endAt: TimeType
}

export type ProjectAnalyticsRequestDto = AnalyticsDateRangeRequestDto & {
  agentId?: string
}

export type AnalyticsDailyPointDto = {
  date: string
  value: number
}

export type AnalyticsCategoryDailyPointDto = {
  date: string
  agentId: string
  agentName: string
  categoryId?: string
  categoryName: string
  value: number
  isUncategorized: boolean
}

/**
 * A change of the name or of the description of a category during the period. The classifications
 * made after it read the new name and description, so the counts before and after are not fully
 * comparable. It holds no text: the versions themselves have their own permission.
 */
export type AnalyticsCategoryChangeDto = {
  /** The category of the agent, as in `AnalyticsCategoryDailyPointDto.categoryId`. */
  categoryId: string
  /** The UTC day of the change, as in the daily points. */
  date: string
  changedAt: TimeType
  /** The number of the version the change made: the category is at this version from then on. */
  revision: number
  nameChanged: boolean
  descriptionChanged: boolean
}
