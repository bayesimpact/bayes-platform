import { Injectable } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"

@Injectable()
export class CountersOnlySessionRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /**
   * The counters-only conversations with no message since `idleSince`, oldest first. Queried by
   * table name: the PublicAgentSession entity belongs to the public-chat domain. Deleted
   * sessions are included: their text goes too.
   */
  async findIdleSessionIds({
    idleSince,
    excludedSessionIds,
    limit,
  }: {
    idleSince: Date
    excludedSessionIds: string[]
    limit: number
  }): Promise<string[]> {
    const rows = await this.transactionService.getManager().query<{ id: string }[]>(
      `SELECT "id"
      FROM "public_agent_session"
      WHERE "counters_only"
        AND "purged_at" IS NULL
        AND COALESCE("last_activity_at", "created_at") < $1
        AND NOT ("id" = ANY($2::uuid[]))
      ORDER BY "last_activity_at" ASC
      LIMIT $3`,
      [idleSince, excludedSessionIds, limit],
    )
    return rows.map((row) => row.id)
  }
}
