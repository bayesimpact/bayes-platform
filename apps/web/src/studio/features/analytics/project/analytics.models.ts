import type {
  AnalyticsCategoryChangeDto,
  AnalyticsCategoryDailyPointDto,
  AnalyticsDailyPointDto,
} from "@bayes-platform/api-contracts"

export type AnalyticsDailyPoint = AnalyticsDailyPointDto
export type AnalyticsCategoryDailyPoint = AnalyticsCategoryDailyPointDto
/** A change of the name or of the description of a category, on a day of the period. */
export type AnalyticsCategoryChange = AnalyticsCategoryChangeDto
