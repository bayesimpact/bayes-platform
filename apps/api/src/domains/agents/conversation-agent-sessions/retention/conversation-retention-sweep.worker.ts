import { OnWorkerEvent, Processor, WorkerHost } from "@nestjs/bullmq"
import { Logger } from "@nestjs/common"
import type { Job } from "bullmq"
import { describeFailedJob } from "@/common/logger/describe-failed-job"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentMemoriesService } from "@/domains/agents/memories/agent-memories.service"
import {
  CONVERSATION_RETENTION_SWEEP_QUEUE_NAME,
  COUNTERS_ONLY_SWEEP_JOB_NAME,
} from "./conversation-retention.constants"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConversationRetentionSweepService } from "./conversation-retention-sweep.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { CountersOnlySweepService } from "./counters-only-sweep.service"

// Two at a time: a long nightly purge must not delay the erasure of the counters-only
// conversations, which people are told happens within minutes.
@Processor(CONVERSATION_RETENTION_SWEEP_QUEUE_NAME, { concurrency: 2 })
export class ConversationRetentionSweepWorker extends WorkerHost {
  private readonly logger = new Logger(ConversationRetentionSweepWorker.name)

  constructor(
    private readonly retentionSweepService: ConversationRetentionSweepService,
    private readonly agentMemoriesService: AgentMemoriesService,
    private readonly countersOnlySweepService: CountersOnlySweepService,
  ) {
    super()
  }

  async process(job: Job): Promise<void> {
    if (job.name === COUNTERS_ONLY_SWEEP_JOB_NAME) {
      await this.countersOnlySweepService.eraseIdleConversations()
      return
    }
    // Agent memory deliberately outlives conversations, with its own expiry
    // (ADR 0023). The two sweeps never block each other.
    let expiredMemoryCount = 0
    try {
      expiredMemoryCount = await this.agentMemoriesService.deleteExpired()
    } catch (error) {
      this.logger.error("Agent memory expiry failed", (error as Error).stack)
    }
    const { purgedCount } = await this.retentionSweepService.sweepExpiredConversations()
    this.logger.log(
      `Conversation retention sweep finished (${purgedCount} session(s) purged, ${expiredMemoryCount} expired memory fact(s) deleted).`,
    )
  }

  @OnWorkerEvent("failed")
  onFailed(job: Job | undefined, error: Error): void {
    this.logger.error(`Job failed: ${describeFailedJob(job, error)}`, error.stack)
  }
}
