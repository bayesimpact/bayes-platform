import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, beforeEach } from "@jest/globals"
import { getQueueToken } from "@nestjs/bullmq"
import { ConnectRepository } from "@/common/entities/connect-repository"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { evaluationConversationDatasetFactory } from "../datasets/evaluation-conversation-dataset.factory"
import type { EvaluationConversationDatasetRecord } from "../datasets/records/evaluation-conversation-dataset-record.entity"
import { evaluationConversationDatasetRecordFactory } from "../datasets/records/evaluation-conversation-dataset-record.factory"
import { EvaluationConversationDatasetRecordRepository } from "../datasets/records/evaluation-conversation-dataset-record.repository"
import { evaluationConversationDatasetSubsetFactory } from "../datasets/subsets/evaluation-conversation-dataset-subset.factory"
import { EVALUATION_CONVERSATION_RUN_QUEUE_NAME } from "./evaluation-conversation-run.constants"
import { evaluationConversationRunFactory } from "./evaluation-conversation-run.factory"
import { EvaluationConversationRunStarterService } from "./evaluation-conversation-run-starter.service"
import { EvaluationConversationRunStatusNotifierService } from "./evaluation-conversation-run-status-notifier.service"

const mockQueue = { addBulk: jest.fn() }
const mockStatusNotifier = { notifyRunStatusChanged: jest.fn() }

describe("EvaluationConversationRunStarterService", () => {
  let service: EvaluationConversationRunStarterService
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      providers: [
        EvaluationConversationRunStarterService,
        EvaluationConversationDatasetRecordRepository,
        { provide: getQueueToken(EVALUATION_CONVERSATION_RUN_QUEUE_NAME), useValue: mockQueue },
        { provide: EvaluationConversationRunStatusNotifierService, useValue: mockStatusNotifier },
      ],
    })
    repositories = setup.getAllRepositories()
    service = setup.module.get(EvaluationConversationRunStarterService)
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    jest.clearAllMocks()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  const seedRunAndDatasetRecords = async (datasetRecordCount: number) => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        agent: { name: "Helpful Assistant", type: "conversation" },
        agentSettings: { instructions: "Answer the question." },
      },
    )

    const dataset = evaluationConversationDatasetFactory
      .transient({ organization, project })
      .build({ name: "My Dataset" })
    await repositories.evaluationConversationDatasetRepository.save(dataset)

    const datasetRecords: EvaluationConversationDatasetRecord[] = []
    for (let index = 0; index < datasetRecordCount; index += 1) {
      const datasetRecord = evaluationConversationDatasetRecordFactory
        .transient({ organization, project, evaluationConversationDataset: dataset })
        .build({ input: `Question ${index}`, expectedOutput: `Answer ${index}` })
      await repositories.evaluationConversationDatasetRecordRepository.save(datasetRecord)
      datasetRecords.push(datasetRecord)
    }

    const run = evaluationConversationRunFactory
      .transient({
        organization,
        project,
        agent,
        agentSettings,
        evaluationConversationDataset: dataset,
      })
      .build({ status: "pending", summary: null })
    await repositories.evaluationConversationRunRepository.save(run)

    return { organizationId: organization.id, projectId: project.id, run, datasetRecords }
  }

  it("startRun - should works", async () => {
    const { organizationId, projectId, run, datasetRecords } = await seedRunAndDatasetRecords(2)

    await service.startRun({
      evaluationConversationRunId: run.id,
      organizationId,
      projectId,
      recordLimit: null,
    })

    const records = await repositories.evaluationConversationRunRecordRepository.find({
      where: { evaluationConversationRunId: run.id },
    })
    expect(records).toHaveLength(2)
    expect(records.every((record) => record.status === "running")).toBe(true)
    expect(records.map((record) => record.evaluationConversationDatasetRecordId).sort()).toEqual(
      datasetRecords.map((datasetRecord) => datasetRecord.id).sort(),
    )
    // Records carry snapshot copies of the dataset record content.
    expect(records.map((record) => record.input).sort()).toEqual(
      datasetRecords.map((datasetRecord) => datasetRecord.input).sort(),
    )
    expect(records.map((record) => record.expectedOutput).sort()).toEqual(
      datasetRecords.map((datasetRecord) => datasetRecord.expectedOutput).sort(),
    )

    // One bulk enqueue with one job per record, keyed by the record id.
    expect(mockQueue.addBulk).toHaveBeenCalledTimes(1)
    const enqueuedJobs = mockQueue.addBulk.mock.calls[0]![0]
    expect(enqueuedJobs).toHaveLength(2)
    expect(enqueuedJobs.map((job: { opts: { jobId: string } }) => job.opts.jobId).sort()).toEqual(
      records.map((record) => record.id).sort(),
    )

    const updatedRun = await repositories.evaluationConversationRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("running")
    expect(updatedRun.summary).toEqual({
      total: 2,
      graded: 0,
      errors: 0,
      running: 2,
      averageScore: null,
    })
  })

  it("startRun - should skip fan-out when the run is no longer pending", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(2)

    // A cancel that lands before the execute worker picks the job up.
    await repositories.evaluationConversationRunRepository.update(
      { id: run.id },
      { status: "cancelled" },
    )

    await service.startRun({
      evaluationConversationRunId: run.id,
      organizationId,
      projectId,
      recordLimit: null,
    })

    const records = await repositories.evaluationConversationRunRecordRepository.find({
      where: { evaluationConversationRunId: run.id },
    })
    expect(records).toHaveLength(0)
    expect(mockQueue.addBulk).not.toHaveBeenCalled()

    const updatedRun = await repositories.evaluationConversationRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("cancelled")
  })

  it("startRun - keeps a run cancelled while its records were created", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(2)
    const runRecordRepository = repositories.evaluationConversationRunRecordRepository
    const saveRecords = runRecordRepository.save.bind(runRecordRepository)
    // A cancel lands after the run was loaded "pending", before it moves to "running".
    jest
      .spyOn(runRecordRepository, "save")
      .mockImplementationOnce(async (...args: Parameters<typeof saveRecords>) => {
        await repositories.evaluationConversationRunRepository.update(run.id, {
          status: "cancelled",
        })
        return saveRecords(...args)
      })

    await service.startRun({
      evaluationConversationRunId: run.id,
      organizationId,
      projectId,
      recordLimit: null,
    })

    const updatedRun = await repositories.evaluationConversationRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("cancelled")
    expect(mockQueue.addBulk).not.toHaveBeenCalled()
    // Its records are cancelled, as a cancel leaves them.
    const records = await runRecordRepository.find({
      where: { evaluationConversationRunId: run.id },
    })
    expect(records).toHaveLength(2)
    expect(records.every((record) => record.status === "cancelled")).toBe(true)
  })

  it("startRun - keeps a run cancelled while it loaded an empty dataset", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(0)
    jest
      .spyOn(EvaluationConversationDatasetRecordRepository.prototype, "findForRun")
      .mockImplementationOnce(async () => {
        await repositories.evaluationConversationRunRepository.update(run.id, {
          status: "cancelled",
        })
        return []
      })

    await service.startRun({
      evaluationConversationRunId: run.id,
      organizationId,
      projectId,
      recordLimit: null,
    })

    const updatedRun = await repositories.evaluationConversationRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("cancelled")
    expect(mockStatusNotifier.notifyRunStatusChanged).not.toHaveBeenCalled()
  })

  it("startRun - keeps a run cancelled when it fails to enqueue after the cancel", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(2)
    mockQueue.addBulk.mockImplementationOnce(async () => {
      await repositories.evaluationConversationRunRepository.update(run.id, {
        status: "cancelled",
      })
      throw new Error("The queue is down")
    })

    await expect(
      service.startRun({
        evaluationConversationRunId: run.id,
        organizationId,
        projectId,
        recordLimit: null,
      }),
    ).rejects.toThrow("Failed to start evaluation run")

    const updatedRun = await repositories.evaluationConversationRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("cancelled")
    const records = await repositories.evaluationConversationRunRecordRepository.find({
      where: { evaluationConversationRunId: run.id },
    })
    expect(records.every((record) => record.status === "cancelled")).toBe(true)
  })

  it("startRun - should only process recordLimit", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(3)

    await service.startRun({
      evaluationConversationRunId: run.id,
      organizationId,
      projectId,
      recordLimit: 1,
    })

    const records = await repositories.evaluationConversationRunRecordRepository.find({
      where: { evaluationConversationRunId: run.id },
    })
    expect(records).toHaveLength(1)

    const updatedRun = await repositories.evaluationConversationRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.summary).toEqual({
      total: 1,
      graded: 0,
      errors: 0,
      running: 1,
      averageScore: null,
    })
  })

  it("startRun - should ask only the records of the run's subset, first ones first", async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      { agent: { name: "Helpful Assistant", type: "conversation" } },
    )
    const dataset = await repositories.evaluationConversationDatasetRepository.save(
      evaluationConversationDatasetFactory.transient({ organization, project }).build(),
    )
    const subset = await repositories.evaluationConversationDatasetSubsetRepository.save(
      evaluationConversationDatasetSubsetFactory
        .transient({ organization, project, evaluationConversationDataset: dataset })
        .build({ name: "Pricing" }),
    )
    await repositories.evaluationConversationDatasetRecordRepository.save(
      [
        { input: "Third of the subset", subsetId: subset.id, minute: 4 },
        { input: "Of the dataset alone", subsetId: null, minute: 1 },
        { input: "First of the subset", subsetId: subset.id, minute: 2 },
        { input: "Second of the subset", subsetId: subset.id, minute: 3 },
      ].map(({ input, subsetId, minute }) =>
        evaluationConversationDatasetRecordFactory
          .transient({ organization, project, evaluationConversationDataset: dataset })
          .build({
            input,
            evaluationConversationDatasetSubsetId: subsetId,
            createdAt: new Date(`2026-11-01T10:0${minute}:00Z`),
          }),
      ),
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
        .build({
          status: "pending",
          summary: null,
          evaluationConversationDatasetSubsetId: subset.id,
        }),
    )

    await service.startRun({
      evaluationConversationRunId: run.id,
      organizationId: organization.id,
      projectId: project.id,
      recordLimit: 2,
    })

    const records = await repositories.evaluationConversationRunRecordRepository.find({
      where: { evaluationConversationRunId: run.id },
    })
    expect(records.map((record) => record.input).sort()).toEqual([
      "First of the subset",
      "Second of the subset",
    ])
  })

  it("startRun - should keep a description written while it creates the records", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(2)
    const runRecordRepository = repositories.evaluationConversationRunRecordRepository
    const saveRecords = runRecordRepository.save.bind(runRecordRepository)
    // A person writes the description of the pending run while its records are created.
    jest
      .spyOn(runRecordRepository, "save")
      .mockImplementationOnce(async (...args: Parameters<typeof saveRecords>) => {
        await repositories.evaluationConversationRunRepository.update(run.id, {
          description: "Checks the shorter greeting",
        })
        return saveRecords(...args)
      })

    await service.startRun({
      evaluationConversationRunId: run.id,
      organizationId,
      projectId,
      recordLimit: null,
    })

    const updatedRun = await repositories.evaluationConversationRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("running")
    expect(updatedRun.description).toBe("Checks the shorter greeting")
  })

  it("startRun - should keep a description written before it fails to enqueue", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(2)
    mockQueue.addBulk.mockImplementationOnce(async () => {
      await repositories.evaluationConversationRunRepository.update(run.id, {
        description: "Checks the shorter greeting",
      })
      throw new Error("The queue is down")
    })

    await expect(
      service.startRun({
        evaluationConversationRunId: run.id,
        organizationId,
        projectId,
        recordLimit: null,
      }),
    ).rejects.toThrow("Failed to start evaluation run")

    const updatedRun = await repositories.evaluationConversationRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("failed")
    expect(updatedRun.description).toBe("Checks the shorter greeting")
  })

  it("startRun - should complete immediately when the dataset has no record", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(0)

    await service.startRun({
      evaluationConversationRunId: run.id,
      organizationId,
      projectId,
      recordLimit: null,
    })

    expect(mockQueue.addBulk).not.toHaveBeenCalled()

    const records = await repositories.evaluationConversationRunRecordRepository.find({
      where: { evaluationConversationRunId: run.id },
    })
    expect(records).toHaveLength(0)

    const updatedRun = await repositories.evaluationConversationRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("completed")
    expect(updatedRun.summary).toEqual({
      total: 0,
      graded: 0,
      errors: 0,
      running: 0,
      averageScore: null,
    })

    expect(mockStatusNotifier.notifyRunStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({
        evaluationConversationRunId: run.id,
        status: "completed",
      }),
    )
  })

  it("startRun - should throws when run not found", async () => {
    const { organizationId, projectId } = await seedRunAndDatasetRecords(1)

    await expect(
      service.startRun({
        evaluationConversationRunId: "00000000-0000-0000-0000-000000000000",
        organizationId,
        projectId,
        recordLimit: null,
      }),
    ).rejects.toThrow(/not found/)

    expect(mockQueue.addBulk).not.toHaveBeenCalled()
  })

  it("startRun - marks the run failed when it cannot load its records", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(2)
    jest
      .spyOn(EvaluationConversationDatasetRecordRepository.prototype, "findForRun")
      .mockRejectedValueOnce(new Error("The database is down"))

    await expect(
      service.startRun({
        evaluationConversationRunId: run.id,
        organizationId,
        projectId,
        recordLimit: null,
      }),
    ).rejects.toThrow("The database is down")

    // Left "pending", the run would wait for ever for a start that will not come.
    const updatedRun = await repositories.evaluationConversationRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("failed")
    expect(mockStatusNotifier.notifyRunStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({ evaluationConversationRunId: run.id, status: "failed" }),
    )
    expect(mockQueue.addBulk).not.toHaveBeenCalled()
  })

  describe("with the records a series fixed", () => {
    const startOn = async (
      datasetRecordIds: string[] | undefined,
      seeded: Awaited<ReturnType<typeof seedRunAndDatasetRecords>>,
    ) => {
      await service.startRun({
        evaluationConversationRunId: seeded.run.id,
        organizationId: seeded.organizationId,
        projectId: seeded.projectId,
        recordLimit: null,
        ...(datasetRecordIds === undefined ? {} : { datasetRecordIds }),
      })
      const runRecords = await repositories.evaluationConversationRunRecordRepository.find({
        where: { evaluationConversationRunId: seeded.run.id },
      })
      const datasetRecordIdByRunRecordId = new Map(
        runRecords.map((runRecord) => [
          runRecord.id,
          runRecord.evaluationConversationDatasetRecordId,
        ]),
      )
      const enqueuedJobs: { opts: { jobId: string } }[] = mockQueue.addBulk.mock.calls[0]?.[0] ?? []
      return {
        runRecords,
        enqueuedDatasetRecordIds: enqueuedJobs.map((job) =>
          datasetRecordIdByRunRecordId.get(job.opts.jobId),
        ),
      }
    }

    it("asks the given records, in the given order", async () => {
      const seeded = await seedRunAndDatasetRecords(3)
      const recordA = seeded.datasetRecords[0]!
      const recordC = seeded.datasetRecords[2]!

      const { runRecords, enqueuedDatasetRecordIds } = await startOn(
        [recordC.id, recordA.id],
        seeded,
      )

      expect(runRecords).toHaveLength(2)
      expect(enqueuedDatasetRecordIds).toEqual([recordC.id, recordA.id])
    })

    it("skips a given record that no longer exists", async () => {
      const seeded = await seedRunAndDatasetRecords(2)
      const recordA = seeded.datasetRecords[0]!

      const { runRecords } = await startOn(
        [recordA.id, "00000000-0000-4000-8000-000000000001"],
        seeded,
      )

      expect(
        runRecords.map((runRecord) => runRecord.evaluationConversationDatasetRecordId),
      ).toEqual([recordA.id])
    })

    it("loads the given records in chunks, complete and in the given order", async () => {
      jest.replaceProperty(EvaluationConversationDatasetRecordRepository, "recordIdsPerQuery", 2)
      const findSpy = jest.spyOn(ConnectRepository.prototype, "find")
      const seeded = await seedRunAndDatasetRecords(4)
      const [recordA, recordB, recordC, recordD] = seeded.datasetRecords

      const { runRecords, enqueuedDatasetRecordIds } = await startOn(
        [
          recordD!.id,
          "00000000-0000-4000-8000-000000000001",
          recordB!.id,
          recordA!.id,
          recordC!.id,
        ],
        seeded,
      )

      expect(runRecords).toHaveLength(4)
      expect(enqueuedDatasetRecordIds).toEqual([recordD!.id, recordB!.id, recordA!.id, recordC!.id])
      // Five ids, two per query.
      expect(findSpy).toHaveBeenCalledTimes(3)
    })

    it("loads more given ids than one query can bind", async () => {
      const seeded = await seedRunAndDatasetRecords(2)
      const [recordA, recordB] = seeded.datasetRecords
      // Postgres binds at most 65 535 parameters in one query.
      const missingIds = Array.from({ length: 70_000 }, () => randomUUID())

      const { enqueuedDatasetRecordIds } = await startOn(
        [recordB!.id, ...missingIds, recordA!.id],
        seeded,
      )

      expect(enqueuedDatasetRecordIds).toEqual([recordB!.id, recordA!.id])
    })

    it("asks the whole dataset when the payload has no ids", async () => {
      const seeded = await seedRunAndDatasetRecords(3)

      const { runRecords } = await startOn(undefined, seeded)

      expect(runRecords).toHaveLength(3)
    })
  })
})
