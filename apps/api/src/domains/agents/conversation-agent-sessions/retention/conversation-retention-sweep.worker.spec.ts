import type { Job } from "bullmq"
import type { AgentMemoriesService } from "@/domains/agents/memories/agent-memories.service"
import {
  CONVERSATION_RETENTION_SWEEP_JOB_NAME,
  COUNTERS_ONLY_SWEEP_JOB_NAME,
} from "./conversation-retention.constants"
import type { ConversationRetentionSweepService } from "./conversation-retention-sweep.service"
import { ConversationRetentionSweepWorker } from "./conversation-retention-sweep.worker"
import type { CountersOnlySweepService } from "./counters-only-sweep.service"

describe("ConversationRetentionSweepWorker", () => {
  const buildWorker = () => {
    const sweepExpiredConversations = jest.fn(async () => ({ purgedCount: 0 }))
    const eraseIdleConversations = jest.fn(async () => ({ erasedCount: 0, failedCount: 0 }))
    const worker = new ConversationRetentionSweepWorker(
      { sweepExpiredConversations } as unknown as ConversationRetentionSweepService,
      { deleteExpired: async () => 0 } as unknown as AgentMemoriesService,
      { eraseIdleConversations } as unknown as CountersOnlySweepService,
    )
    return { worker, sweepExpiredConversations, eraseIdleConversations }
  }

  it("erases the idle counters-only conversations, without the nightly purge", async () => {
    const { worker, sweepExpiredConversations, eraseIdleConversations } = buildWorker()

    await worker.process({ name: COUNTERS_ONLY_SWEEP_JOB_NAME } as Job)

    expect(eraseIdleConversations).toHaveBeenCalledTimes(1)
    expect(sweepExpiredConversations).not.toHaveBeenCalled()
  })

  it("runs the nightly purge alone for its own job", async () => {
    const { worker, sweepExpiredConversations, eraseIdleConversations } = buildWorker()

    await worker.process({ name: CONVERSATION_RETENTION_SWEEP_JOB_NAME } as Job)

    expect(sweepExpiredConversations).toHaveBeenCalledTimes(1)
    expect(eraseIdleConversations).not.toHaveBeenCalled()
  })
})
