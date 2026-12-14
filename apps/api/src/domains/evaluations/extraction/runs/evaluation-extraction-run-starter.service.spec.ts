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
import { StructuredExtractionAgentRunLlmService } from "@/domains/agents/shared/structured-extraction-agent-run-llm.service"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { ProjectRepository } from "@/domains/projects/project.repository"
import { LlmModule } from "@/external/llm/llm.module"
import { evaluationExtractionDatasetFactory } from "../datasets/evaluation-extraction-dataset.factory"
import type { EvaluationExtractionDatasetRecord } from "../datasets/records/evaluation-extraction-dataset-record.entity"
import { EVALUATION_EXTRACTION_RUN_QUEUE_NAME } from "./evaluation-extraction-run.constants"
import { evaluationExtractionRunFactory } from "./evaluation-extraction-run.factory"
import { EvaluationExtractionRunCsvExportService } from "./evaluation-extraction-run-csv-export.service"
import { EvaluationExtractionRunGraderService } from "./evaluation-extraction-run-grader.service"
import { EvaluationExtractionRunProcessorService } from "./evaluation-extraction-run-processor.service"
import { EvaluationExtractionRunStarterService } from "./evaluation-extraction-run-starter.service"
import { EvaluationExtractionRunStatusNotifierService } from "./evaluation-extraction-run-status-notifier.service"

const mockQueue = { addBulk: jest.fn() }
const mockStatusNotifier = { notifyRunStatusChanged: jest.fn() }
const mockCsvExport = { generateAndStoreDocument: jest.fn() }

describe("EvaluationExtractionRunStarterService", () => {
  let service: EvaluationExtractionRunStarterService
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [LlmModule],
      providers: [
        EvaluationExtractionRunStarterService,
        // The real processor: it owns the end of a run, which a run on no record reaches at its
        // start.
        EvaluationExtractionRunProcessorService,
        StructuredExtractionAgentRunLlmService,
        EvaluationExtractionRunGraderService,
        { provide: EvaluationExtractionRunStatusNotifierService, useValue: mockStatusNotifier },
        { provide: EvaluationExtractionRunCsvExportService, useValue: mockCsvExport },
        { provide: getQueueToken(EVALUATION_EXTRACTION_RUN_QUEUE_NAME), useValue: mockQueue },
        ProjectRepository,
      ],
    })
    repositories = setup.getAllRepositories()
    service = setup.module.get(EvaluationExtractionRunStarterService)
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
        agent: { name: "Extractor", type: "extraction" },
        agentSettings: {
          outputJsonSchema: { type: "object", properties: { fullName: { type: "string" } } },
        },
      },
    )

    const dataset = evaluationExtractionDatasetFactory.transient({ organization, project }).build({
      name: "My Dataset",
      schemaMapping: {
        "col-name": {
          id: "col-name",
          index: 0,
          originalName: "name",
          finalName: "name",
          role: "input",
        },
      },
    })
    await repositories.evaluationExtractionDatasetRepository.save(dataset)

    const datasetRecords: EvaluationExtractionDatasetRecord[] = []
    for (let index = 0; index < datasetRecordCount; index += 1) {
      const datasetRecord = repositories.evaluationExtractionDatasetRecordRepository.create({
        organizationId: organization.id,
        projectId: project.id,
        evaluationExtractionDatasetId: dataset.id,
        data: { "col-name": `Row ${index}` },
      })
      await repositories.evaluationExtractionDatasetRecordRepository.save(datasetRecord)
      datasetRecords.push(datasetRecord)
    }

    const run = evaluationExtractionRunFactory
      .transient({
        organization,
        project,
        agent,
        agentSettings,
        evaluationExtractionDataset: dataset,
      })
      .build({ status: "pending", summary: null })
    await repositories.evaluationExtractionRunRepository.save(run)

    return { organizationId: organization.id, projectId: project.id, run, datasetRecords }
  }

  it("startRun - should works", async () => {
    const { organizationId, projectId, run, datasetRecords } = await seedRunAndDatasetRecords(2)

    await service.startRun({
      evaluationExtractionRunId: run.id,
      organizationId,
      projectId,
      recordLimit: null,
    })

    const records = await repositories.evaluationExtractionRunRecordRepository.find({
      where: { evaluationExtractionRunId: run.id },
    })
    expect(records).toHaveLength(2)
    expect(records.every((record) => record.status === "running")).toBe(true)
    expect(records.map((record) => record.evaluationExtractionDatasetRecordId).sort()).toEqual(
      datasetRecords.map((datasetRecord) => datasetRecord.id).sort(),
    )

    // One bulk enqueue with one job per record, keyed by the record id.
    expect(mockQueue.addBulk).toHaveBeenCalledTimes(1)
    const enqueuedJobs = mockQueue.addBulk.mock.calls[0]![0]
    expect(enqueuedJobs).toHaveLength(2)
    expect(enqueuedJobs.map((job: { opts: { jobId: string } }) => job.opts.jobId).sort()).toEqual(
      records.map((record) => record.id).sort(),
    )

    const updatedRun = await repositories.evaluationExtractionRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("running")
    expect(updatedRun.summary).toEqual({
      total: 2,
      perfectMatches: 0,
      mismatches: 0,
      errors: 0,
      running: 2,
    })
  })

  it("startRun - should skip fan-out when the run is no longer pending", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(2)

    // A cancel that lands before the execute worker picks the job up.
    await repositories.evaluationExtractionRunRepository.update(
      { id: run.id },
      { status: "cancelled" },
    )

    await service.startRun({
      evaluationExtractionRunId: run.id,
      organizationId,
      projectId,
      recordLimit: null,
    })

    const records = await repositories.evaluationExtractionRunRecordRepository.find({
      where: { evaluationExtractionRunId: run.id },
    })
    expect(records).toHaveLength(0)
    expect(mockQueue.addBulk).not.toHaveBeenCalled()

    const updatedRun = await repositories.evaluationExtractionRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("cancelled")
  })

  it("startRun - keeps a run cancelled while its records were created", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(2)
    const runRecordRepository = repositories.evaluationExtractionRunRecordRepository
    const saveRecords = runRecordRepository.save.bind(runRecordRepository)
    // A cancel lands after the run was loaded "pending", before it moves to "running".
    jest
      .spyOn(runRecordRepository, "save")
      .mockImplementationOnce(async (...args: Parameters<typeof saveRecords>) => {
        await repositories.evaluationExtractionRunRepository.update(run.id, {
          status: "cancelled",
        })
        return saveRecords(...args)
      })

    await service.startRun({
      evaluationExtractionRunId: run.id,
      organizationId,
      projectId,
      recordLimit: null,
    })

    const updatedRun = await repositories.evaluationExtractionRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("cancelled")
    expect(mockQueue.addBulk).not.toHaveBeenCalled()
    // Its records are cancelled, as a cancel leaves them.
    const records = await runRecordRepository.find({
      where: { evaluationExtractionRunId: run.id },
    })
    expect(records).toHaveLength(2)
    expect(records.every((record) => record.status === "cancelled")).toBe(true)
  })

  it("startRun - keeps a run cancelled while it loaded an empty dataset", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(0)
    const getLlmFeatures = ProjectRepository.prototype.getLlmFeatures
    jest
      .spyOn(ProjectRepository.prototype, "getLlmFeatures")
      .mockImplementationOnce(async function (
        this: ProjectRepository,
        ...args: Parameters<typeof getLlmFeatures>
      ) {
        await repositories.evaluationExtractionRunRepository.update(run.id, {
          status: "cancelled",
        })
        return getLlmFeatures.apply(this, args)
      })

    await service.startRun({
      evaluationExtractionRunId: run.id,
      organizationId,
      projectId,
      recordLimit: null,
    })

    const updatedRun = await repositories.evaluationExtractionRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("cancelled")
    expect(mockCsvExport.generateAndStoreDocument).not.toHaveBeenCalled()
    expect(mockStatusNotifier.notifyRunStatusChanged).not.toHaveBeenCalled()
  })

  it("startRun - keeps a run cancelled when it fails to enqueue after the cancel", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(2)
    mockQueue.addBulk.mockImplementationOnce(async () => {
      await repositories.evaluationExtractionRunRepository.update(run.id, {
        status: "cancelled",
      })
      throw new Error("The queue is down")
    })

    await expect(
      service.startRun({
        evaluationExtractionRunId: run.id,
        organizationId,
        projectId,
        recordLimit: null,
      }),
    ).rejects.toThrow("Failed to start evaluation run")

    const updatedRun = await repositories.evaluationExtractionRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("cancelled")
    const records = await repositories.evaluationExtractionRunRecordRepository.find({
      where: { evaluationExtractionRunId: run.id },
    })
    expect(records.every((record) => record.status === "cancelled")).toBe(true)
  })

  it("startRun - marks the run failed and its records in error when it fails to enqueue", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(2)
    mockQueue.addBulk.mockRejectedValueOnce(new Error("The queue is down"))

    await expect(
      service.startRun({
        evaluationExtractionRunId: run.id,
        organizationId,
        projectId,
        recordLimit: null,
      }),
    ).rejects.toThrow("Failed to start evaluation run")

    const updatedRun = await repositories.evaluationExtractionRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("failed")
    const records = await repositories.evaluationExtractionRunRecordRepository.find({
      where: { evaluationExtractionRunId: run.id },
    })
    expect(records).toHaveLength(2)
    expect(records.every((record) => record.status === "error")).toBe(true)
  })

  it("startRun - should only process recordLimit", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(3)

    await service.startRun({
      evaluationExtractionRunId: run.id,
      organizationId,
      projectId,
      recordLimit: 1,
    })

    const records = await repositories.evaluationExtractionRunRecordRepository.find({
      where: { evaluationExtractionRunId: run.id },
    })
    expect(records).toHaveLength(1)

    const updatedRun = await repositories.evaluationExtractionRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.summary).toEqual({
      total: 1,
      perfectMatches: 0,
      mismatches: 0,
      errors: 0,
      running: 1,
    })
  })

  it("startRun - completes at once the run of a dataset with no record", async () => {
    const { organizationId, projectId, run } = await seedRunAndDatasetRecords(0)

    await service.startRun({
      evaluationExtractionRunId: run.id,
      organizationId,
      projectId,
      recordLimit: null,
    })

    const updatedRun = await repositories.evaluationExtractionRunRepository.findOneByOrFail({
      id: run.id,
    })
    // No record job will ever end this run: it must not stay "running".
    expect(updatedRun.status).toBe("completed")
    expect(updatedRun.summary).toEqual({
      total: 0,
      perfectMatches: 0,
      mismatches: 0,
      errors: 0,
      running: 0,
    })
    expect(mockQueue.addBulk).not.toHaveBeenCalled()
    // Like any completed run, it gets its export and tells its status to the people who watch it.
    expect(mockCsvExport.generateAndStoreDocument).toHaveBeenCalledTimes(1)
    expect(mockStatusNotifier.notifyRunStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({ evaluationExtractionRunId: run.id, status: "completed" }),
    )
  })

  it("startRun - should throws when run not found", async () => {
    const { organizationId, projectId } = await seedRunAndDatasetRecords(1)

    await expect(
      service.startRun({
        evaluationExtractionRunId: "00000000-0000-0000-0000-000000000000",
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
      .spyOn(ConnectRepository.prototype, "find")
      .mockRejectedValueOnce(new Error("The database is down"))

    await expect(
      service.startRun({
        evaluationExtractionRunId: run.id,
        organizationId,
        projectId,
        recordLimit: null,
      }),
    ).rejects.toThrow("The database is down")

    // Left "pending", the run would wait for ever for a start that will not come.
    const updatedRun = await repositories.evaluationExtractionRunRepository.findOneByOrFail({
      id: run.id,
    })
    expect(updatedRun.status).toBe("failed")
    expect(mockStatusNotifier.notifyRunStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({ evaluationExtractionRunId: run.id, status: "failed" }),
    )
    expect(mockQueue.addBulk).not.toHaveBeenCalled()
  })

  describe("with the records a series fixed", () => {
    const startOn = async (
      datasetRecordIds: string[] | undefined,
      seeded: Awaited<ReturnType<typeof seedRunAndDatasetRecords>>,
    ) => {
      await service.startRun({
        evaluationExtractionRunId: seeded.run.id,
        organizationId: seeded.organizationId,
        projectId: seeded.projectId,
        recordLimit: null,
        ...(datasetRecordIds === undefined ? {} : { datasetRecordIds }),
      })
      const runRecords = await repositories.evaluationExtractionRunRecordRepository.find({
        where: { evaluationExtractionRunId: seeded.run.id },
      })
      const datasetRecordIdByRunRecordId = new Map(
        runRecords.map((runRecord) => [
          runRecord.id,
          runRecord.evaluationExtractionDatasetRecordId,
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

      expect(runRecords.map((runRecord) => runRecord.evaluationExtractionDatasetRecordId)).toEqual([
        recordA.id,
      ])
    })

    it("loads the given records in chunks, complete and in the given order", async () => {
      jest.replaceProperty(EvaluationExtractionRunStarterService, "datasetRecordIdsPerQuery", 2)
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
