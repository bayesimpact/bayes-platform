import { PROJECT_AGENT_SESSION_CATEGORY_REVISION_READ_PERMISSION } from "@bayes-platform/api-contracts"
import ChartCard, { type DailyMetricPoint } from "@bayes-platform/ui/components/ChartCard"
import { DateRangeCalendarWithPresetsPopover } from "@bayes-platform/ui/components/DateRangeCalendarWithPresets"
import { getLast7DaysRange } from "@bayes-platform/ui/lib/date-range-presets"
import { useCallback, useEffect, useState } from "react"
import type { DateRange } from "react-day-picker"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { GridHeader } from "@/common/components/grid/Grid"
import { selectAgentSettingsDataByAgentId } from "@/common/features/agents/agent-settings/agent-settings.selectors"
import {
  selectCurrentAgentData,
  selectCurrentAgentId,
} from "@/common/features/agents/agents.selectors"
import { getAgentIcon } from "@/common/features/agents/components/AgentIcon"
import { selectCurrentOrganizationId } from "@/common/features/organizations/organizations.selectors"
import {
  selectCurrentProjectData,
  selectCurrentProjectId,
} from "@/common/features/projects/projects.selectors"
import { useGetAgentRoute } from "@/common/hooks/use-get-path"
import { useCurrentId, useValue } from "@/common/hooks/use-value"
import { useAppDispatch, useAppSelector } from "@/common/store/hooks"
import {
  selectAgentAnalyticsAvgUserQuestionsPerSessionPerDay,
  selectAgentAnalyticsCategoryChanges,
  selectAgentAnalyticsConversationsByCategoryPerDay,
  selectAgentAnalyticsConversationsPerDay,
  selectAgentAnalyticsEmptySessionsPerDay,
} from "@/studio/features/analytics/agent/agent-analytics.selectors"
import { loadAgentAnalytics } from "@/studio/features/analytics/agent/agent-analytics.thunks"
import { CategoryRankingCard } from "@/studio/features/analytics/agent/components/CategoryRankingCard"
import { EmptySessionsNotice } from "@/studio/features/analytics/components/EmptySessionsNotice"
import { dateRangeToAnalyticsQueryBounds } from "@/studio/features/analytics/project/analytics-date-range"
import { AsyncRoute } from "../../common/routes/AsyncRoute"
import { ErrorRoute } from "../../common/routes/ErrorRoute"
import { StudioRoutes } from "./helpers"

function sumDailyMetricValues(series: DailyMetricPoint[]): number {
  return series.reduce((sum, point) => sum + point.value, 0)
}

function meanDailyMetricValues(series: DailyMetricPoint[]): number {
  if (series.length === 0) {
    return 0
  }
  return sumDailyMetricValues(series) / series.length
}

function getInitialAnalyticsBounds() {
  const initialRange = getLast7DaysRange()
  return dateRangeToAnalyticsQueryBounds({
    from: initialRange.from,
    to: initialRange.to,
  })!
}

export function AgentAnalyticsRoute() {
  const agentId = useCurrentId(selectCurrentAgentId)
  const dispatch = useAppDispatch()
  const [bounds, setBounds] = useState(getInitialAnalyticsBounds)

  // FIXME: useMount
  useEffect(() => {
    void dispatch(loadAgentAnalytics(bounds))
  }, [dispatch, bounds])

  const conversations = useAppSelector(selectAgentAnalyticsConversationsPerDay)
  const avgQuestions = useAppSelector(selectAgentAnalyticsAvgUserQuestionsPerSessionPerDay)
  const conversationsByCategoryPerDay = useAppSelector(
    selectAgentAnalyticsConversationsByCategoryPerDay,
  )
  const categoryChanges = useAppSelector(selectAgentAnalyticsCategoryChanges)
  const emptySessions = useAppSelector(selectAgentAnalyticsEmptySessionsPerDay)

  if (!agentId) return <ErrorRoute error="Missing valid agent ID" />
  return (
    <AsyncRoute
      data={[
        conversations,
        avgQuestions,
        conversationsByCategoryPerDay,
        categoryChanges,
        emptySessions,
      ]}
    >
      <WithData onAnalyticsRangeChange={setBounds} />
    </AsyncRoute>
  )
}

function WithData({
  onAnalyticsRangeChange,
}: {
  onAnalyticsRangeChange: (nextBounds: { startAt: number; endAt: number }) => void
}) {
  const agent = useValue(selectCurrentAgentData)
  const agentSettings = useValue(selectAgentSettingsDataByAgentId({ agentId: agent.id }))
  const conversationsPoints = useValue(selectAgentAnalyticsConversationsPerDay)
  const avgQuestionsPoints = useValue(selectAgentAnalyticsAvgUserQuestionsPerSessionPerDay)
  const categoryPoints = useValue(selectAgentAnalyticsConversationsByCategoryPerDay)
  const categoryChanges = useValue(selectAgentAnalyticsCategoryChanges)
  const emptySessionsPoints = useValue(selectAgentAnalyticsEmptySessionsPerDay)
  const project = useValue(selectCurrentProjectData)
  const organizationId = useCurrentId(selectCurrentOrganizationId)
  const projectId = useCurrentId(selectCurrentProjectId)
  const { t } = useTranslation("agentAnalytics")
  const navigate = useNavigate()
  const agentRoute = useGetAgentRoute()

  const handleBack = () => navigate(agentRoute)

  const onRangeChange = useCallback(
    (range: DateRange | undefined) => {
      const next = dateRangeToAnalyticsQueryBounds(range)
      if (next) {
        onAnalyticsRangeChange(next)
      }
    },
    [onAnalyticsRangeChange],
  )

  const Icon = getAgentIcon(agent.type)
  const hasConfiguredCategoryTaxonomy = agentSettings.hasCategories ?? false
  // The versions of a category live in the project settings, for those allowed to read them.
  const versionsHref = project.permissions.includes(
    PROJECT_AGENT_SESSION_CATEGORY_REVISION_READ_PERMISSION,
  )
    ? `${StudioRoutes.projectAdmin.build({ organizationId, projectId })}?tab=categories`
    : undefined

  return (
    <>
      <GridHeader
        onBack={handleBack}
        title={t("list.pageTitle")}
        description={
          <>
            <div className="capitalize-first">{agent.name}</div> •
            <div className="capitalize-first">{t(`agent:create.typeDialog.${agent.type}`)}</div>
            <Icon />
          </>
        }
      />

      <div className="flex flex-col gap-6 p-6">
        <div className="flex flex-wrap items-center justify-end gap-4">
          <DateRangeCalendarWithPresetsPopover
            defaultPreset="last7Days"
            onRangeChange={onRangeChange}
            placeholder={t("dateRangePlaceholder")}
            align="end"
          />
        </div>

        <EmptySessionsNotice
          conversationTotal={sumDailyMetricValues(conversationsPoints)}
          emptySessionTotal={sumDailyMetricValues(emptySessionsPoints)}
        />

        <div className="grid gap-6 lg:grid-cols-1 xl:grid-cols-2">
          <ChartCard
            title={t("conversationsChart.title")}
            description={t("conversationsChart.description")}
            metricLabel={t("conversationsChart.metricLabel")}
            data={conversationsPoints}
            getSummaryValue={sumDailyMetricValues}
          />
          <ChartCard
            title={t("avgQuestionsChart.title")}
            description={t("avgQuestionsChart.description")}
            metricLabel={t("avgQuestionsChart.metricLabel")}
            data={avgQuestionsPoints}
            getSummaryValue={meanDailyMetricValues}
          />
        </div>

        {hasConfiguredCategoryTaxonomy ? (
          <CategoryRankingCard
            points={categoryPoints}
            categoryChanges={categoryChanges}
            versionsHref={versionsHref}
            conversationTotal={sumDailyMetricValues(conversationsPoints)}
            allDates={conversationsPoints.map((point) => point.date)}
          />
        ) : null}
      </div>
    </>
  )
}
