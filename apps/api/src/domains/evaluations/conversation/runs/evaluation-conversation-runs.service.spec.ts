import { EVALUATION_CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH } from "@bayes-platform/api-contracts"
import { afterAll, beforeAll, beforeEach, jest } from "@jest/globals"
import { NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { evaluationConversationDatasetFactory } from "../datasets/evaluation-conversation-dataset.factory"
import { EvaluationConversationDatasetRecordRepository } from "../datasets/records/evaluation-conversation-dataset-record.repository"
import { evaluationConversationDatasetSubsetFactory } from "../datasets/subsets/evaluation-conversation-dataset-subset.factory"
import { EvaluationConversationDatasetSubsetRepository } from "../datasets/subsets/evaluation-conversation-dataset-subset.repository"
import { evaluationConversationRunFactory } from "./evaluation-conversation-run.factory"
import { EvaluationConversationRunRepository } from "./evaluation-conversation-run.repository"
import { EVALUATION_CONVERSATION_RUN_BATCH_SERVICE } from "./evaluation-conversation-run-batch.interface"
import { EvaluationConversationRunsService } from "./evaluation-conversation-runs.service"
import { EvaluationConversationRunRecordRepository } from "./records/evaluation-conversation-run-record.repository"

describe("EvaluationConversationRunsService", () => {
  let service: EvaluationConversationRunsService
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  // The queue: only the removal of jobs is called here.
  const batchService = {
    removePendingExecuteRun: jest.fn<(runId: string) => Promise<void>>(),
    removePendingRunRecords: jest.fn<(runRecordIds: string[]) => Promise<void>>(),
  }

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      providers: [
        EvaluationConversationRunsService,
        EvaluationConversationRunRepository,
        EvaluationConversationDatasetSubsetRepository,
        EvaluationConversationDatasetRecordRepository,
        EvaluationConversationRunRecordRepository,
        { provide: EVALUATION_CONVERSATION_RUN_BATCH_SERVICE, useValue: batchService },
      ],
    })
    repositories = setup.getAllRepositories()
    service = setup.module.get(EvaluationConversationRunsService)
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    batchService.removePendingExecuteRun.mockReset().mockResolvedValue(undefined)
    batchService.removePendingRunRecords.mockReset().mockResolvedValue(undefined)
  })

  /** A pending run of a project, with its scope. */
  const seedRun = async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      { agent: { type: "conversation" } },
    )
    const dataset = await repositories.evaluationConversationDatasetRepository.save(
      evaluationConversationDatasetFactory.transient({ organization, project }).build(),
    )
    const run = await repositories.evaluationConversationRunRepository.save(
      evaluationConversationRunFactory
        .transient({
          organization,
          project,
          agent,
          agentSettings,
          evaluationConversationDataset: dataset,
        })
        .build({ description: "Before the change" }),
    )
    const connectScope: RequiredConnectScope = {
      organizationId: organization.id,
      projectId: project.id,
    }
    return { run, connectScope }
  }

  const storedDescriptionOf = async (runId: string) =>
    (await repositories.evaluationConversationRunRepository.findOneByOrFail({ id: runId }))
      .description

  describe("setRunDescription", () => {
    it("stores the description trimmed, and returns the run with it", async () => {
      const { run, connectScope } = await seedRun()

      const updated = await service.setRunDescription({
        connectScope,
        evaluationConversationRun: run,
        description: "  Checks the shorter greeting  ",
      })

      expect(updated.description).toBe("Checks the shorter greeting")
      expect(await storedDescriptionOf(run.id)).toBe("Checks the shorter greeting")
    })

    it("keeps the time of change, which a finished run's duration is read from", async () => {
      const { run, connectScope } = await seedRun()
      const finishedAt = new Date("2026-01-02T10:00:00.000Z")
      await repositories.evaluationConversationRunRepository.query(
        `UPDATE "evaluation_conversation_run" SET "updated_at" = $1 WHERE "id" = $2`,
        [finishedAt, run.id],
      )
      const finishedRun = await repositories.evaluationConversationRunRepository.findOneByOrFail({
        id: run.id,
      })

      const updated = await service.setRunDescription({
        connectScope,
        evaluationConversationRun: finishedRun,
        description: "Checks the shorter greeting",
      })

      expect(updated.updatedAt).toEqual(finishedAt)
      const stored = await repositories.evaluationConversationRunRepository.findOneByOrFail({
        id: run.id,
      })
      expect(stored.updatedAt).toEqual(finishedAt)
      expect(stored.description).toBe("Checks the shorter greeting")
    })

    it.each([null, "   "])("clears the description with %j", async (description) => {
      const { run, connectScope } = await seedRun()

      const updated = await service.setRunDescription({
        connectScope,
        evaluationConversationRun: run,
        description,
      })

      expect(updated.description).toBeNull()
      expect(await storedDescriptionOf(run.id)).toBeNull()
    })

    it("refuses a description that is too long and keeps the one stored", async () => {
      const { run, connectScope } = await seedRun()

      await expect(
        service.setRunDescription({
          connectScope,
          evaluationConversationRun: run,
          description: "a".repeat(EVALUATION_CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH + 1),
        }),
      ).rejects.toThrow(UnprocessableEntityException)
      expect(await storedDescriptionOf(run.id)).toBe("Before the change")
    })

    it("answers not found for a run deleted since it was loaded", async () => {
      const { run, connectScope } = await seedRun()
      await repositories.evaluationConversationRunRepository.softDelete(run.id)

      await expect(
        service.setRunDescription({
          connectScope,
          evaluationConversationRun: run,
          description: "Checks the shorter greeting",
        }),
      ).rejects.toThrow(NotFoundException)
    })

    it("answers not found for a run of another project", async () => {
      const { run } = await seedRun()
      const other = await seedRun()

      await expect(
        service.setRunDescription({
          connectScope: other.connectScope,
          evaluationConversationRun: run,
          description: "Checks the shorter greeting",
        }),
      ).rejects.toThrow(NotFoundException)
      expect(await storedDescriptionOf(run.id)).toBe("Before the change")
    })
  })

  describe("the jobs of a subset's runs", () => {
    /** A run of a subset of the dataset, and a run of the whole dataset. */
    const seedSubsetRuns = async () => {
      const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
        repositories,
        { agent: { type: "conversation" } },
      )
      const dataset = await repositories.evaluationConversationDatasetRepository.save(
        evaluationConversationDatasetFactory.transient({ organization, project }).build(),
      )
      const subset = await repositories.evaluationConversationDatasetSubsetRepository.save(
        evaluationConversationDatasetSubsetFactory
          .transient({ organization, project, evaluationConversationDataset: dataset })
          .build(),
      )
      const runOf = (subsetId: string | null) =>
        repositories.evaluationConversationRunRepository.save(
          evaluationConversationRunFactory
            .transient({
              organization,
              project,
              agent,
              agentSettings,
              evaluationConversationDataset: dataset,
            })
            .build({ evaluationConversationDatasetSubsetId: subsetId }),
        )
      const subsetRun = await runOf(subset.id)
      await runOf(null)
      const connectScope: RequiredConnectScope = {
        organizationId: organization.id,
        projectId: project.id,
      }
      return { subset, subsetRun, connectScope }
    }

    it("finds the jobs of the runs of the subset alone, and removes none", async () => {
      const { subset, subsetRun, connectScope } = await seedSubsetRuns()

      expect(
        await service.findPendingJobsOfSubsetRuns({ connectScope, subsetId: subset.id }),
      ).toEqual([{ evaluationConversationRunId: subsetRun.id, runRecordIds: [] }])
      expect(batchService.removePendingExecuteRun).not.toHaveBeenCalled()
    })

    it("removes the jobs of every deleted run, even after one fails", async () => {
      batchService.removePendingExecuteRun.mockRejectedValueOnce(new Error("Redis is down"))
      const firstRunId = crypto.randomUUID()
      const secondRunId = crypto.randomUUID()
      const runRecordId = crypto.randomUUID()

      await service.removePendingJobsOfDeletedRuns([
        { evaluationConversationRunId: firstRunId, runRecordIds: [] },
        { evaluationConversationRunId: secondRunId, runRecordIds: [runRecordId] },
      ])

      expect(batchService.removePendingExecuteRun.mock.calls).toEqual([[firstRunId], [secondRunId]])
      expect(batchService.removePendingRunRecords.mock.calls).toEqual([[[runRecordId]]])
    })
  })
})
