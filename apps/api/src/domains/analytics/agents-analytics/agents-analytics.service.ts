import type { TimeType } from "@bayes-platform/api-contracts"
import { Injectable } from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import type { Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { Agent } from "@/domains/agents/agent.entity"
import { ConversationAgentSession } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.entity"
import { ConversationAgentSessionCategory } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session-category.entity"
import { AgentSessionCategory } from "@/domains/agents/session-categories/agent-session-category.entity"
import { AgentMessage } from "@/domains/agents/shared/agent-session-messages/agent-message.entity"
import {
  getDayKeySql,
  getExcludePlaygroundSql,
  getQualifiedColumnSql,
  getUtcDayKeys,
} from "@/domains/analytics/shared/analytics-conversation-metrics.helpers"

import type {
  AnalyticsCategoryChange,
  AnalyticsCategoryDailyPoint,
  AnalyticsDailyPoint,
} from "@/domains/analytics/shared/analytics-metrics.types"
import { getPublicSessionCategoryRows } from "@/domains/analytics/shared/public-session-category-rows.helper"
import {
  getAllSessionsDailyTotals,
  getAvgUserQuestionsPerSession,
} from "@/domains/analytics/shared/session-daily-totals.helper"
import { PublicAgentSession } from "@/domains/public-chat/public-agent-sessions/public-agent-session.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentCategoryChangeRepository } from "./agent-category-change.repository"

@Injectable()
export class AgentsAnalyticsService {
  private readonly conversationAgentSessionConnectRepository: ConnectRepository<ConversationAgentSession>
  private readonly publicAgentSessionConnectRepository: ConnectRepository<PublicAgentSession>
  private readonly conversationAgentSessionAlias = "conversationAgentSession"
  private readonly publicAgentSessionAlias = "publicAgentSession"
  private readonly sessionCategoryAlias = "sessionCategory"
  private readonly categoryAlias = "category"
  private readonly agentAlias = "agent"
  private readonly userMessageAlias = "userMessage"

  constructor(
    @InjectRepository(ConversationAgentSession)
    conversationAgentSessionRepository: Repository<ConversationAgentSession>,
    @InjectRepository(PublicAgentSession)
    publicAgentSessionRepository: Repository<PublicAgentSession>,
    private readonly agentCategoryChangeRepository: AgentCategoryChangeRepository,
  ) {
    this.conversationAgentSessionConnectRepository = new ConnectRepository(
      conversationAgentSessionRepository,
      this.conversationAgentSessionAlias,
    )
    this.publicAgentSessionConnectRepository = new ConnectRepository(
      publicAgentSessionRepository,
      this.publicAgentSessionAlias,
    )
  }

  async getConversationsPerDay({
    connectScope,
    agentId,
    startAt,
    endAt,
  }: {
    connectScope: RequiredConnectScope
    agentId: string
    startAt: TimeType
    endAt: TimeType
  }): Promise<AnalyticsDailyPoint[]> {
    const dayKeys = getUtcDayKeys(startAt, endAt)
    const totalsByDay = await this.getAllSessionsDailyTotals({
      connectScope,
      agentId,
      startAt,
      endAt,
    })

    return dayKeys.map((day) => ({
      date: day,
      value: totalsByDay.get(day)?.sessions ?? 0,
    }))
  }

  async getAvgUserQuestionsPerSessionPerDay({
    connectScope,
    agentId,
    startAt,
    endAt,
  }: {
    connectScope: RequiredConnectScope
    agentId: string
    startAt: TimeType
    endAt: TimeType
  }): Promise<AnalyticsDailyPoint[]> {
    const dayKeys = getUtcDayKeys(startAt, endAt)
    const totalsByDay = await this.getAllSessionsDailyTotals({
      connectScope,
      agentId,
      startAt,
      endAt,
    })

    return dayKeys.map((day) => ({
      date: day,
      value: getAvgUserQuestionsPerSession(totalsByDay.get(day)),
    }))
  }

  async getEmptySessionsPerDay({
    connectScope,
    agentId,
    startAt,
    endAt,
  }: {
    connectScope: RequiredConnectScope
    agentId: string
    startAt: TimeType
    endAt: TimeType
  }): Promise<AnalyticsDailyPoint[]> {
    const dayKeys = getUtcDayKeys(startAt, endAt)
    const totalsByDay = await this.getAllSessionsDailyTotals({
      connectScope,
      agentId,
      startAt,
      endAt,
    })

    return dayKeys.map((day) => ({
      date: day,
      value: totalsByDay.get(day)?.emptySessions ?? 0,
    }))
  }

  async getConversationsByCategoryPerDay({
    connectScope,
    agentId,
    startAt,
    endAt,
  }: {
    connectScope: RequiredConnectScope
    agentId: string
    startAt: TimeType
    endAt: TimeType
  }): Promise<AnalyticsCategoryDailyPoint[]> {
    const dayExpr = getDayKeySql(this.conversationAgentSessionAlias, "created_at")
    const createdAtCol = getQualifiedColumnSql(this.conversationAgentSessionAlias, "created_at")
    const sessionIdCol = getQualifiedColumnSql(this.conversationAgentSessionAlias, "id")
    const sessionAgentIdCol = getQualifiedColumnSql(this.conversationAgentSessionAlias, "agent_id")
    const agentNameCol = getQualifiedColumnSql(this.agentAlias, "name")

    const sessionCategoryTable = this.conversationAgentSessionConnectRepository
      .newQueryBuilderWithConnectScope(connectScope)
      .subQuery()
      .select(
        getQualifiedColumnSql(this.sessionCategoryAlias, "conversation_agent_session_id"),
        "session_id",
      )
      .addSelect(getQualifiedColumnSql(this.categoryAlias, "id"), "category_id")
      .addSelect(getQualifiedColumnSql(this.categoryAlias, "name"), "category_name")
      .from(ConversationAgentSessionCategory, this.sessionCategoryAlias)
      .innerJoin(
        AgentSessionCategory,
        this.categoryAlias,
        `${getQualifiedColumnSql(this.categoryAlias, "id")} = ${getQualifiedColumnSql(this.sessionCategoryAlias, "agent_session_category_id")} AND ${getQualifiedColumnSql(this.categoryAlias, "deleted_at")} IS NULL`,
      )
      .getQuery()

    const categorizedRows = await this.conversationAgentSessionConnectRepository
      .newQueryBuilderWithConnectScope(connectScope)
      .innerJoin(
        Agent,
        this.agentAlias,
        `${getQualifiedColumnSql(this.agentAlias, "id")} = ${sessionAgentIdCol}`,
      )
      .innerJoin(
        `(${sessionCategoryTable})`,
        "active_categories",
        `active_categories.session_id = ${sessionIdCol}`,
      )
      .select(dayExpr, "date")
      .addSelect(sessionAgentIdCol, "agentId")
      .addSelect(agentNameCol, "agentName")
      .addSelect("active_categories.category_id", "categoryId")
      .addSelect("active_categories.category_name", "categoryName")
      .addSelect("COUNT(*)::int", "value")
      .andWhere(`${sessionAgentIdCol} = :agentId`, { agentId })
      .andWhere(`${createdAtCol} BETWEEN :startAt AND :endAt`, {
        startAt: new Date(startAt),
        endAt: new Date(endAt),
      })
      .andWhere(getExcludePlaygroundSql(this.conversationAgentSessionAlias))
      .groupBy(dayExpr)
      .addGroupBy(sessionAgentIdCol)
      .addGroupBy(agentNameCol)
      .addGroupBy("active_categories.category_id")
      .addGroupBy("active_categories.category_name")
      .orderBy("date", "ASC")
      .addOrderBy("active_categories.category_name", "ASC")
      .getRawMany<{
        date: string
        agentId: string
        agentName: string
        categoryId: string
        categoryName: string
        value: string
      }>()

    const uncategorizedRows = await this.conversationAgentSessionConnectRepository
      .newQueryBuilderWithConnectScope(connectScope)
      .innerJoin(
        Agent,
        this.agentAlias,
        `${getQualifiedColumnSql(this.agentAlias, "id")} = ${sessionAgentIdCol}`,
      )
      .select(dayExpr, "date")
      .addSelect(sessionAgentIdCol, "agentId")
      .addSelect(agentNameCol, "agentName")
      .addSelect("COUNT(*)::int", "value")
      .andWhere(`${sessionAgentIdCol} = :agentId`, { agentId })
      .andWhere(`${createdAtCol} BETWEEN :startAt AND :endAt`, {
        startAt: new Date(startAt),
        endAt: new Date(endAt),
      })
      .andWhere(getExcludePlaygroundSql(this.conversationAgentSessionAlias))
      .andWhere(
        `NOT EXISTS (${this.conversationAgentSessionConnectRepository
          .newQueryBuilderWithConnectScope(connectScope)
          .subQuery()
          .select("1")
          .from(ConversationAgentSessionCategory, this.sessionCategoryAlias)
          .innerJoin(
            AgentSessionCategory,
            this.categoryAlias,
            `${getQualifiedColumnSql(this.categoryAlias, "id")} = ${getQualifiedColumnSql(this.sessionCategoryAlias, "agent_session_category_id")} AND ${getQualifiedColumnSql(this.categoryAlias, "deleted_at")} IS NULL`,
          )
          .where(
            `${getQualifiedColumnSql(this.sessionCategoryAlias, "conversation_agent_session_id")} = ${sessionIdCol}`,
          )
          .getQuery()})`,
      )
      // A session without a user message is not a conversation (#1165).
      .andWhere(
        `EXISTS (${this.conversationAgentSessionConnectRepository
          .newQueryBuilderWithConnectScope(connectScope)
          .subQuery()
          .select("1")
          .from(AgentMessage, this.userMessageAlias)
          .where(
            `${getQualifiedColumnSql(this.userMessageAlias, "session_id")} = ${sessionIdCol} AND ${getQualifiedColumnSql(this.userMessageAlias, "role")} = :userRole`,
          )
          .getQuery()})`,
        { userRole: "user" },
      )
      .groupBy(dayExpr)
      .addGroupBy(sessionAgentIdCol)
      .addGroupBy(agentNameCol)
      .orderBy("date", "ASC")
      .getRawMany<{
        date: string
        agentId: string
        agentName: string
        value: string
      }>()

    // PUBLIC (embed) sessions enter the same aggregation (#616), summed
    // with the conversation rows per (date, category).
    const publicRows = await getPublicSessionCategoryRows({
      publicAgentSessionConnectRepository: this.publicAgentSessionConnectRepository,
      messageEntity: AgentMessage,
      connectScope,
      agentId,
      startAt,
      endAt,
    })

    const categorizedByKey = new Map<string, AnalyticsCategoryDailyPoint>()
    for (const row of [...categorizedRows, ...publicRows.categorizedRows]) {
      const key = `${row.date}|${row.categoryId}`
      const existing = categorizedByKey.get(key)
      if (existing) {
        existing.value += Number(row.value)
      } else {
        categorizedByKey.set(key, {
          date: row.date,
          agentId: row.agentId,
          agentName: row.agentName,
          categoryId: row.categoryId,
          categoryName: row.categoryName,
          value: Number(row.value),
          isUncategorized: false,
        })
      }
    }
    const categorizedPoints = [...categorizedByKey.values()]

    const uncategorizedByKey = new Map<string, AnalyticsCategoryDailyPoint>()
    for (const row of [...uncategorizedRows, ...publicRows.uncategorizedRows]) {
      if (Number(row.value) <= 0) continue
      const key = row.date
      const existing = uncategorizedByKey.get(key)
      if (existing) {
        existing.value += Number(row.value)
      } else {
        uncategorizedByKey.set(key, {
          date: row.date,
          agentId: row.agentId,
          agentName: row.agentName,
          categoryName: "uncategorized",
          value: Number(row.value),
          isUncategorized: true,
        })
      }
    }
    const uncategorizedPoints = [...uncategorizedByKey.values()]

    return [...categorizedPoints, ...uncategorizedPoints].sort(
      (firstPoint, secondPoint) =>
        firstPoint.date.localeCompare(secondPoint.date) ||
        firstPoint.categoryName.localeCompare(secondPoint.categoryName),
    )
  }

  /**
   * The changes of name or description made during the period to the categories of the agent,
   * the oldest first.
   */
  async getCategoryChanges({
    connectScope,
    agentId,
    startAt,
    endAt,
  }: {
    connectScope: RequiredConnectScope
    agentId: string
    startAt: TimeType
    endAt: TimeType
  }): Promise<AnalyticsCategoryChange[]> {
    return this.agentCategoryChangeRepository.findChangesOfAgent(connectScope, {
      agentId,
      startAt: new Date(startAt),
      endAt: new Date(endAt),
    })
  }

  private getAllSessionsDailyTotals(params: {
    connectScope: RequiredConnectScope
    agentId: string
    startAt: TimeType
    endAt: TimeType
  }) {
    return getAllSessionsDailyTotals({
      conversationAgentSessionConnectRepository: this.conversationAgentSessionConnectRepository,
      conversationAgentSessionAlias: this.conversationAgentSessionAlias,
      publicAgentSessionConnectRepository: this.publicAgentSessionConnectRepository,
      publicAgentSessionAlias: this.publicAgentSessionAlias,
      messageEntity: AgentMessage,
      ...params,
    })
  }
}
