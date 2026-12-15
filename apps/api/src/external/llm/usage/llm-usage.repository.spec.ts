import type { DataSource, EntityManager } from "typeorm"
import { TransactionService } from "@/common/transaction/transaction.service"
import { type LlmUsageRecord, LlmUsageRepository } from "./llm-usage.repository"

const record: LlmUsageRecord = {
  organizationId: "organization-id",
  projectId: "project-id",
  agentId: "agent-id",
  agentMessageId: null,
  model: "model-name",
  provider: "provider-name",
  callKind: "answer",
  inputTokens: 120,
  outputTokens: 80,
  cacheReadTokens: 20,
  cacheWriteTokens: 5,
  reasoningTokens: 20,
}

describe("LlmUsageRepository.insert", () => {
  it("writes on the data source, outside the transaction of the caller", async () => {
    const transactionQuery = jest.fn()
    const transactionManager = { query: transactionQuery } as unknown as EntityManager
    const dataSourceQuery = jest.fn().mockResolvedValue(undefined)
    const dataSource = {
      query: dataSourceQuery,
      manager: { query: jest.fn() },
      transaction: (run: (manager: EntityManager) => Promise<unknown>) => run(transactionManager),
    } as unknown as DataSource
    const transactionService = new TransactionService(dataSource)
    const repository = new LlmUsageRepository(dataSource)

    await transactionService.run(() => repository.insert(record))

    expect(dataSourceQuery).toHaveBeenCalledTimes(1)
    expect(dataSourceQuery).toHaveBeenCalledWith(expect.stringContaining("INSERT INTO llm_usage"), [
      "organization-id",
      "project-id",
      "agent-id",
      null,
      "model-name",
      "provider-name",
      "answer",
      120,
      80,
      20,
      5,
      20,
    ])
    expect(transactionQuery).not.toHaveBeenCalled()
  })
})
