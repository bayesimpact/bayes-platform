import type { Queue } from "bullmq"
import {
  CONVERSATION_RETENTION_SWEEP_JOB_NAME,
  COUNTERS_ONLY_SWEEP_JOB_NAME,
} from "./conversation-retention.constants"
import { ConversationRetentionSweepSchedulerService } from "./conversation-retention-sweep-scheduler.service"

describe("ConversationRetentionSweepSchedulerService", () => {
  it("registers the nightly purge, and the erasure of counters-only conversations every 5 minutes", async () => {
    const upsertJobScheduler = jest.fn(async () => {})
    const service = new ConversationRetentionSweepSchedulerService({
      upsertJobScheduler,
    } as unknown as Queue)

    await service.onModuleInit()

    expect(upsertJobScheduler).toHaveBeenCalledWith(
      expect.any(String),
      { pattern: expect.any(String) },
      expect.objectContaining({ name: CONVERSATION_RETENTION_SWEEP_JOB_NAME }),
    )
    expect(upsertJobScheduler).toHaveBeenCalledWith(
      expect.any(String),
      { every: 5 * 60 * 1000 },
      expect.objectContaining({ name: COUNTERS_ONLY_SWEEP_JOB_NAME }),
    )
  })
})
