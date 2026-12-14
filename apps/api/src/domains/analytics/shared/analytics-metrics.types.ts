export type AnalyticsDailyPoint = { date: string; value: number }

export type AnalyticsCategoryDailyPoint = {
  date: string
  agentId: string
  agentName: string
  categoryId?: string
  categoryName: string
  value: number
  isUncategorized: boolean
}

/** A change of the name or of the description of a category of an agent. */
export type AnalyticsCategoryChange = {
  categoryId: string
  date: string
  changedAt: Date
  revision: number
  nameChanged: boolean
  descriptionChanged: boolean
}
