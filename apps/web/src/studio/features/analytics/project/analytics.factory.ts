import { faker } from "@faker-js/faker"
import { Factory } from "fishery"
import type { Agent } from "@/common/features/agents/agents.models"
import type {
  AnalyticsCategoryChange,
  AnalyticsCategoryDailyPoint,
  AnalyticsDailyPoint,
} from "./analytics.models"

class AnalyticsDailyPointFactory extends Factory<AnalyticsDailyPoint> {}

export const analyticsDailyPointFactory = AnalyticsDailyPointFactory.define(({ params }) => ({
  date: params.date ?? faker.date.recent().toISOString().slice(0, 10),
  value: params.value ?? faker.number.int({ min: 0, max: 100 }),
}))

type AnalyticsCategoryDailyPointTransientParams = {
  agent: Agent
}

class AnalyticsCategoryDailyPointFactory extends Factory<
  AnalyticsCategoryDailyPoint,
  AnalyticsCategoryDailyPointTransientParams
> {}

export const analyticsCategoryDailyPointFactory = AnalyticsCategoryDailyPointFactory.define(
  ({ params, transientParams }) => {
    const { agent } = transientParams
    if (!agent) {
      throw new Error(
        "Agent must be provided in transient params to build an AnalyticsCategoryDailyPoint",
      )
    }
    const isUncategorized = params.isUncategorized ?? false
    return {
      date: params.date ?? faker.date.recent().toISOString().slice(0, 10),
      agentId: params.agentId ?? agent.id,
      agentName: params.agentName ?? agent.name,
      ...(params.categoryId !== undefined ? { categoryId: params.categoryId } : {}),
      categoryName: params.categoryName ?? faker.commerce.department(),
      value: params.value ?? faker.number.int({ min: 0, max: 50 }),
      isUncategorized,
    }
  },
)

class AnalyticsCategoryChangeFactory extends Factory<AnalyticsCategoryChange> {}

/** A change of description by default. `changedAt` follows `date`. */
export const analyticsCategoryChangeFactory = AnalyticsCategoryChangeFactory.define(
  ({ params }) => {
    const date = params.date ?? faker.date.recent().toISOString().slice(0, 10)
    return {
      categoryId: params.categoryId ?? faker.string.uuid(),
      date,
      changedAt: params.changedAt ?? new Date(`${date}T10:00:00Z`).getTime(),
      revision: params.revision ?? 2,
      nameChanged: params.nameChanged ?? false,
      descriptionChanged: params.descriptionChanged ?? true,
    }
  },
)
