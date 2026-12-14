import type {
  AgentParamsDto,
  AgentTypeDto,
  AnalyticsRangeDto,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useSuspenseQueries } from "@tanstack/react-query"
import { AgentPageHeader } from "@/components/shared/AgentPageHeader"
import { PageContainer } from "@/components/shared/PageContainer"
import { meanOf, sumOf } from "../analytics"
import {
  averageQuestionsPerDayQueryOptions,
  conversationsByCategoryQueryOptions,
  conversationsPerDayQueryOptions,
  emptySessionsPerDayQueryOptions,
} from "../api/queries"
import type { AnalyticsRange, AnalyticsSearch } from "../schemas"
import { CategoryRankingCard } from "./CategoryRankingCard"
import { DateRangeFilter } from "./DateRangeFilter"
import { EmptySessionsNotice } from "./EmptySessionsNotice"
import { MetricChartCard } from "./MetricChartCard"

export type AnalyticsPageProps = {
  agent: AgentParamsDto
  agentName: string
  agentType: AgentTypeDto
  /** Whether the agent sorts its conversations into categories: their ranking shows then. */
  hasCategories: boolean
  /** The period picked, the two days it runs between, and today, as date fields hold them. */
  range: AnalyticsRange
  days: { from: string; to: string }
  today: string
  /** The same period, as the API is asked. */
  bounds: AnalyticsRangeDto
  onSearchChange: (changes: Partial<AnalyticsSearch>) => void
}

/**
 * The analytics of an agent's conversations over a period, as the Studio of apps/web shows
 * them: the conversations and the average number of questions by day, a word on the sessions
 * left out for having no question, and the ranking of the categories for an agent that has some.
 */
export function AnalyticsPage({
  agent,
  agentName,
  agentType,
  hasCategories,
  range,
  days,
  today,
  bounds,
  onSearchChange,
}: AnalyticsPageProps) {
  const { t } = useLingui()
  const [conversations, averageQuestions, categories, emptySessions] = useSuspenseQueries({
    queries: [
      conversationsPerDayQueryOptions(agent, bounds),
      averageQuestionsPerDayQueryOptions(agent, bounds),
      conversationsByCategoryQueryOptions(agent, bounds),
      emptySessionsPerDayQueryOptions(agent, bounds),
    ],
  })
  const conversationTotal = sumOf(conversations.data)
  return (
    <PageContainer>
      <AgentPageHeader
        title={<Trans>Agent analytics</Trans>}
        agent={agent}
        agentName={agentName}
        agentType={agentType}
      />
      <DateRangeFilter range={range} days={days} today={today} onChange={onSearchChange} />
      <EmptySessionsNotice
        conversationTotal={conversationTotal}
        emptySessionTotal={sumOf(emptySessions.data)}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <MetricChartCard
          title={t`Conversations per day`}
          description={t`Conversational sessions started each day for this agent`}
          metricLabel={t`Total conversations`}
          summary={conversationTotal}
          points={conversations.data}
          isWhole
        />
        <MetricChartCard
          title={t`Avg. user questions per session`}
          description={t`Average user messages per session per day for this agent`}
          metricLabel={t({
            message: "Per day",
            comment: "The headline figure of a chart: the mean of its daily values",
          })}
          summary={meanOf(averageQuestions.data)}
          points={averageQuestions.data}
          isWhole={false}
        />
      </div>
      {hasCategories ? (
        <CategoryRankingCard
          points={categories.data}
          allDates={conversations.data.map((point) => point.date)}
          conversationTotal={conversationTotal}
        />
      ) : null}
    </PageContainer>
  )
}
