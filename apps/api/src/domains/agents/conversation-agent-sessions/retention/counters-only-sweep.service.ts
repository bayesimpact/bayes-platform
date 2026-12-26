import { COUNTERS_ONLY_IDLE_MINUTES } from "@bayes-platform/api-contracts"
import { Injectable, Logger } from "@nestjs/common"
import { metrics } from "@opentelemetry/api"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConversationAgentSessionPurgeService } from "./conversation-agent-session-purge.service"
import {
  CONVERSATION_RETENTION_SWEEP_BATCH_LIMIT,
  CONVERSATION_RETENTION_SWEEP_MAX_BATCHES_PER_RUN,
} from "./conversation-retention.constants"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { CountersOnlySessionRepository } from "./counters-only-session.repository"

/**
 * Erases the text of the conversations that keep counters only, a short time after their last
 * message. The rows stay, as after the nightly purge: number of conversations and messages,
 * categories, dates, votes, and the token ledger.
 */
@Injectable()
export class CountersOnlySweepService {
  private readonly logger = new Logger(CountersOnlySweepService.name)
  private readonly meter = metrics.getMeter("retention-sweep")
  private readonly erasedCounter = this.meter.createCounter("retention.counters_only.erased", {
    description: "Counters-only conversations whose text was erased after inactivity",
  })
  private readonly failedCounter = this.meter.createCounter("retention.counters_only.failed", {
    description: "Counters-only conversations whose erasure failed and is tried again",
  })

  constructor(
    private readonly countersOnlySessionRepository: CountersOnlySessionRepository,
    private readonly purgeService: ConversationAgentSessionPurgeService,
  ) {}

  async eraseIdleConversations(): Promise<{ erasedCount: number; failedCount: number }> {
    const idleSince = new Date(Date.now() - COUNTERS_ONLY_IDLE_MINUTES * 60 * 1000)
    // Out of this run only: a session that failed is selected again by the next one.
    const failedSessionIds: string[] = []
    let erasedCount = 0

    for (let batch = 0; batch < CONVERSATION_RETENTION_SWEEP_MAX_BATCHES_PER_RUN; batch++) {
      const sessionIds = await this.countersOnlySessionRepository.findIdleSessionIds({
        idleSince,
        excludedSessionIds: failedSessionIds,
        limit: CONVERSATION_RETENTION_SWEEP_BATCH_LIMIT,
      })
      for (const sessionId of sessionIds) {
        try {
          const { purged } = await this.purgeService.purgePublicSessionContent(sessionId, {
            idleSince,
          })
          if (purged) erasedCount += 1
        } catch (error) {
          failedSessionIds.push(sessionId)
          this.logger.error(
            `Erasure failed for session ${sessionId}; retried on the next run: ${(error as Error).message}`,
          )
        }
      }
      if (sessionIds.length < CONVERSATION_RETENTION_SWEEP_BATCH_LIMIT) break
    }

    if (erasedCount > 0) this.erasedCounter.add(erasedCount)
    if (failedSessionIds.length > 0) this.failedCounter.add(failedSessionIds.length)
    if (erasedCount > 0 || failedSessionIds.length > 0) {
      this.logger.log(
        `Counters-only sweep erased ${erasedCount} conversation(s), ${failedSessionIds.length} failed.`,
      )
    }
    return { erasedCount, failedCount: failedSessionIds.length }
  }
}
