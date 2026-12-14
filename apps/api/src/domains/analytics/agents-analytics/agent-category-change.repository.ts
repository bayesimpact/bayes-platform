import { Injectable } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import type { AnalyticsCategoryChange } from "@/domains/analytics/shared/analytics-metrics.types"

@Injectable()
export class AgentCategoryChangeRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /**
   * The changes of name or description made during the period to the project categories the agent
   * uses, the oldest first. The first revision of a category is its creation, not a change. Each
   * change is keyed by the category of the agent, the way the daily points are.
   */
  async findChangesOfAgent(
    connectScope: RequiredConnectScope,
    { agentId, startAt, endAt }: { agentId: string; startAt: Date; endAt: Date },
  ): Promise<AnalyticsCategoryChange[]> {
    return this.transactionService.getManager().query<AnalyticsCategoryChange[]>(
      `SELECT agent_category.id AS "categoryId",
              to_char(timezone('UTC', category_revision.created_at)::date, 'YYYY-MM-DD') AS "date",
              category_revision.created_at AS "changedAt",
              category_revision.revision AS "revision",
              category_revision.name <> previous_revision.name AS "nameChanged",
              COALESCE(category_revision.description, '')
                <> COALESCE(previous_revision.description, '') AS "descriptionChanged"
       FROM agent_session_category agent_category
       JOIN agent ON agent.id = agent_category.agent_id
       JOIN project_agent_session_category_revision category_revision
         ON category_revision.project_agent_session_category_id =
            agent_category.project_agent_session_category_id
       JOIN project_agent_session_category_revision previous_revision
         ON previous_revision.project_agent_session_category_id =
            category_revision.project_agent_session_category_id
        AND previous_revision.revision = category_revision.revision - 1
       WHERE agent_category.agent_id = $1
         AND agent_category.deleted_at IS NULL
         AND agent.organization_id = $2
         AND agent.project_id = $3
         AND category_revision.created_at BETWEEN $4 AND $5
       ORDER BY category_revision.created_at ASC, agent_category.id ASC`,
      [agentId, connectScope.organizationId, connectScope.projectId, startAt, endAt],
    )
  }
}
