import { Injectable } from "@nestjs/common"
import type { Repository } from "typeorm"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { PublicAgentSession } from "./public-agent-session.entity"

/** A conversation opened by an App, as the apps domain sees it. */
export type AppConversationRecord = {
  id: string
  agentId: string
  appInstallationId: string
  externalVisitorId: string | null
  createdAt: Date
}

/**
 * Sessions opened by an installed App. They carry no session token: the App
 * authenticates every call, and its installation id scopes every lookup.
 */
@Injectable()
export class PublicAgentSessionRepository {
  constructor(private readonly transactionService: TransactionService) {}

  async createAppSession({
    connectScope,
    agentId,
    appInstallationId,
    externalVisitorId,
  }: {
    connectScope: RequiredConnectScope
    agentId: string
    appInstallationId: string
    externalVisitorId: string
  }): Promise<AppConversationRecord> {
    const session = await this.repo().save(
      this.repo().create({
        organizationId: connectScope.organizationId,
        projectId: connectScope.projectId,
        agentId,
        appInstallationId,
        embedConfigId: null,
        sessionTokenHash: null,
        externalVisitorId,
        lastActivityAt: new Date(),
        countersOnly: await this.projectKeepsCountersOnly(connectScope.projectId),
      }),
    )
    return {
      id: session.id,
      agentId: session.agentId,
      appInstallationId,
      externalVisitorId: session.externalVisitorId,
      createdAt: session.createdAt,
    }
  }

  /** A session of this installation and agent, or null: another App's session is not found. */
  findAppSession({
    connectScope,
    appInstallationId,
    agentId,
    sessionId,
  }: {
    connectScope: RequiredConnectScope
    appInstallationId: string
    agentId: string
    sessionId: string
  }): Promise<PublicAgentSession | null> {
    return this.repo().findOne({
      where: {
        id: sessionId,
        organizationId: connectScope.organizationId,
        projectId: connectScope.projectId,
        appInstallationId,
        agentId,
      },
    })
  }

  /**
   * Whether the project keeps counters only for the conversations of the public. Read by table
   * name: the Project entity belongs to another domain.
   */
  async projectKeepsCountersOnly(projectId: string): Promise<boolean> {
    const rows = await this.transactionService
      .getManager()
      .query<{ conversationStorage: string }[]>(
        `SELECT conversation_storage AS "conversationStorage" FROM "project" WHERE id = $1`,
        [projectId],
      )
    return rows[0]?.conversationStorage === "counters_only"
  }

  /**
   * Opens a turn of the session, in one statement so that it cannot cross the erasure: the last
   * activity moves to now, and the session takes the counters-only rule when its project has it.
   * Returns null when the text of a counters-only session is already erased: nothing may be
   * written to it any more, since the sweep never comes back to it.
   */
  async startTurn(sessionId: string): Promise<{ countersOnly: boolean } | null> {
    const [rows] = await this.transactionService
      .getManager()
      .query<[{ countersOnly: boolean }[], number]>(
        `UPDATE "public_agent_session" AS s
        SET "last_activity_at" = $2,
            "updated_at" = now(),
            "counters_only" = s."counters_only" OR p."conversation_storage" = 'counters_only'
        FROM "project" AS p
        WHERE s."id" = $1
          AND p."id" = s."project_id"
          AND NOT (
            s."purged_at" IS NOT NULL
            AND (s."counters_only" OR p."conversation_storage" = 'counters_only')
          )
        RETURNING s."counters_only" AS "countersOnly"`,
        [sessionId, new Date()],
      )
    return rows[0] ?? null
  }

  private repo(): Repository<PublicAgentSession> {
    return this.transactionService.getManager().getRepository(PublicAgentSession)
  }
}
