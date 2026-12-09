import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, beforeEach } from "@jest/globals"
import { NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { type AllRepositories, clearTestDatabase } from "@/common/test/test-database"
import {
  setupTransactionalTestDatabase,
  teardownTestDatabase,
} from "@/common/test/test-transaction-manager"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { userFactory } from "@/domains/users/user.factory"
import { EvaluationsModule } from "../../evaluations.module"
import { evaluationExtractionDatasetFactory } from "../datasets/evaluation-extraction-dataset.factory"
import { EvaluationExtractionDatasetsService } from "../datasets/evaluation-extraction-datasets.service"
import type { EvaluationExtractionDatasetRecord } from "../datasets/records/evaluation-extraction-dataset-record.entity"
import { evaluationExtractionDatasetRecordFactory } from "../datasets/records/evaluation-extraction-dataset-record.factory"
import type {
  EvaluationExtractionRun,
  EvaluationExtractionRunKeyMapping,
  EvaluationExtractionRunStatus,
  EvaluationExtractionRunSummary,
} from "../runs/evaluation-extraction-run.entity"
import { evaluationExtractionRunFactory } from "../runs/evaluation-extraction-run.factory"
import { EVALUATION_EXTRACTION_RUN_BATCH_SERVICE } from "../runs/evaluation-extraction-run-batch.interface"
import { EvaluationExtractionRunStatusNotifierService } from "../runs/evaluation-extraction-run-status-notifier.service"
import { EvaluationExtractionRunsService } from "../runs/evaluation-extraction-runs.service"
import type { EvaluationExtractionRunRecordStatus } from "../runs/records/evaluation-extraction-run-record.entity"
import { evaluationExtractionRunRecordFactory } from "../runs/records/evaluation-extraction-run-record.factory"
import { evaluationExtractionRunSeriesFactory } from "./evaluation-extraction-run-series.factory"
import { EvaluationExtractionRunSeriesService } from "./evaluation-extraction-run-series.service"

const KEY_MAPPING: EvaluationExtractionRunKeyMapping = [
  { agentOutputKey: "title", datasetColumnId: "title", mode: "scored" },
  { agentOutputKey: "summary", datasetColumnId: "summary", mode: "fyi" },
]

describe("EvaluationExtractionRunSeriesService", () => {
  let service: EvaluationExtractionRunSeriesService
  let datasetsService: EvaluationExtractionDatasetsService
  let notifyRunStatusChanged: jest.SpyInstance
  let setup: Awaited<ReturnType<typeof setupTransactionalTestDatabase>>
  let repositories: AllRepositories

  const mockEnqueueExecuteRun = jest.fn()
  const mockRemovePendingExecuteRun = jest.fn()
  const mockRemovePendingRunRecords = jest.fn()

  beforeAll(async () => {
    setup = await setupTransactionalTestDatabase({
      additionalImports: [EvaluationsModule],
      applyOverrides: (moduleBuilder) =>
        moduleBuilder.overrideProvider(EVALUATION_EXTRACTION_RUN_BATCH_SERVICE).useValue({
          enqueueExecuteRun: mockEnqueueExecuteRun,
          removePendingExecuteRun: mockRemovePendingExecuteRun,
          enqueueRunRecords: jest.fn().mockResolvedValue(undefined),
          retryRunRecords: jest.fn().mockResolvedValue(undefined),
          removePendingRunRecords: mockRemovePendingRunRecords,
        }),
    })
    repositories = setup.getAllRepositories()
    service = setup.module.get(EvaluationExtractionRunSeriesService)
    datasetsService = setup.module.get(EvaluationExtractionDatasetsService)
    notifyRunStatusChanged = jest.spyOn(
      setup.module.get(EvaluationExtractionRunStatusNotifierService),
      "notifyRunStatusChanged",
    )
  })

  afterAll(async () => {
    await teardownTestDatabase(setup)
  })

  afterEach(() => {
    // Undoes the spies a test sets on a service, and keeps the notifier spy.
    jest.restoreAllMocks()
    notifyRunStatusChanged = jest.spyOn(
      setup.module.get(EvaluationExtractionRunStatusNotifierService),
      "notifyRunStatusChanged",
    )
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    mockEnqueueExecuteRun.mockReset().mockResolvedValue(undefined)
    mockRemovePendingExecuteRun.mockReset().mockResolvedValue(undefined)
    mockRemovePendingRunRecords.mockReset().mockResolvedValue(undefined)
    notifyRunStatusChanged.mockClear()
  })

  /** An extraction agent, its dataset of `recordCount` records, the oldest first, and a user. */
  const seed = async ({ recordCount }: { recordCount: number }) => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      { agent: { name: "Helpful Assistant", type: "extraction" } },
    )
    const user = await repositories.userRepository.save(userFactory.build())
    const dataset = await repositories.evaluationExtractionDatasetRepository.save(
      evaluationExtractionDatasetFactory.transient({ organization, project }).build(),
    )
    const baseTime = Date.now()
    const datasetRecords: EvaluationExtractionDatasetRecord[] = []
    for (let index = 0; index < recordCount; index += 1) {
      datasetRecords.push(
        await repositories.evaluationExtractionDatasetRecordRepository.save(
          evaluationExtractionDatasetRecordFactory
            .transient({ organization, project, evaluationExtractionDataset: dataset })
            .build({
              data: { title: `Product ${index + 1}`, summary: "A sample summary" },
              createdAt: new Date(baseTime + index * 1000),
            }),
        ),
      )
    }
    const connectScope: RequiredConnectScope = {
      organizationId: organization.id,
      projectId: project.id,
    }
    return {
      organization,
      project,
      agent,
      agentSettings,
      user,
      dataset,
      datasetRecords,
      connectScope,
    }
  }

  type Seeded = Awaited<ReturnType<typeof seed>>

  const fieldsOf = (seeded: Seeded) => ({
    evaluationExtractionDatasetId: seeded.dataset.id,
    agentId: seeded.agent.id,
    agentSettingsId: seeded.agentSettings.id,
    keyMapping: KEY_MAPPING,
    description: "  Checks the titles  ",
    repetitions: 3,
    recordLimit: null,
  })

  /** A series of the seed's dataset with one run per given status, at the positions 1 to N. */
  const seedSeriesWithRuns = async (
    seeded: Seeded,
    runs: { status: EvaluationExtractionRunStatus; summary?: EvaluationExtractionRunSummary }[],
  ) => {
    const { organization, project, agent, agentSettings, dataset, datasetRecords } = seeded
    const series = await repositories.evaluationExtractionRunSeriesRepository.save(
      evaluationExtractionRunSeriesFactory
        .transient({
          organization,
          project,
          agent,
          agentSettings,
          evaluationExtractionDataset: dataset,
        })
        .build({
          keyMapping: KEY_MAPPING,
          repetitions: runs.length,
          datasetRecordIds: datasetRecords.map((record) => record.id),
        }),
    )
    const savedRuns: EvaluationExtractionRun[] = []
    for (const [index, run] of runs.entries()) {
      savedRuns.push(
        await repositories.evaluationExtractionRunRepository.save(
          evaluationExtractionRunFactory
            .transient({
              organization,
              project,
              agent,
              agentSettings,
              evaluationExtractionDataset: dataset,
            })
            .build({
              keyMapping: KEY_MAPPING,
              seriesId: series.id,
              seriesPosition: index + 1,
              status: run.status,
              summary: run.summary ?? null,
            }),
        ),
      )
    }
    return { series, runs: savedRuns }
  }

  const saveRunRecord = (
    seeded: Seeded,
    run: EvaluationExtractionRun,
    datasetRecord: EvaluationExtractionDatasetRecord,
    fields: { status: EvaluationExtractionRunRecordStatus; title?: string },
  ) =>
    repositories.evaluationExtractionRunRecordRepository.save(
      evaluationExtractionRunRecordFactory
        .transient({
          organization: seeded.organization,
          project: seeded.project,
          evaluationExtractionRun: run,
          evaluationExtractionDatasetRecord: datasetRecord,
        })
        .build({
          status: fields.status,
          comparison:
            fields.title === undefined
              ? null
              : {
                  title: { agentValue: fields.title, groundTruth: "Product", status: "match" },
                  summary: { agentValue: randomUUID(), groundTruth: "", status: "fyi" },
                },
        }),
    )

  const summaryOf = (perfectMatches: number, total: number): EvaluationExtractionRunSummary => ({
    total,
    perfectMatches,
    mismatches: total - perfectMatches,
    errors: 0,
    running: 0,
  })

  const seriesCount = () => repositories.evaluationExtractionRunSeriesRepository.count()
  const runCount = () => repositories.evaluationExtractionRunRepository.count()

  describe("createSeries", () => {
    it("creates the pending runs on the first records of the dataset and starts them", async () => {
      const seeded = await seed({ recordCount: 3 })

      const series = await service.createSeries({
        connectScope: seeded.connectScope,
        userId: seeded.user.id,
        fields: { ...fieldsOf(seeded), repetitions: 3, recordLimit: 2 },
      })

      const firstTwoIds = seeded.datasetRecords.slice(0, 2).map((record) => record.id)
      expect(series.datasetRecordIds).toEqual(firstTwoIds)
      expect(series.keyMapping).toEqual(KEY_MAPPING)
      expect(series.description).toBe("Checks the titles")
      expect(series.createdById).toBe(seeded.user.id)
      expect(series.runs.map((run) => run.seriesPosition)).toEqual([1, 2, 3])
      expect(series.runs.every((run) => run.status === "pending")).toBe(true)
      expect(series.runs.every((run) => run.keyMapping.length === 2)).toBe(true)
      expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(3)
      for (const run of series.runs) {
        expect(mockEnqueueExecuteRun).toHaveBeenCalledWith({
          evaluationExtractionRunId: run.id,
          organizationId: seeded.organization.id,
          projectId: seeded.project.id,
          recordLimit: null,
          datasetRecordIds: firstTwoIds,
        })
      }
    })

    it("refuses a dataset with no records, and creates nothing", async () => {
      const seeded = await seed({ recordCount: 0 })

      await expect(
        service.createSeries({
          connectScope: seeded.connectScope,
          userId: seeded.user.id,
          fields: fieldsOf(seeded),
        }),
      ).rejects.toThrow(new UnprocessableEntityException("The dataset has no records"))
      expect(await seriesCount()).toBe(0)
      expect(await runCount()).toBe(0)
    })

    it("refuses an agent that is not an extraction agent, and creates nothing", async () => {
      const seeded = await seed({ recordCount: 1 })
      await repositories.agentRepository.update(seeded.agent.id, { type: "conversation" })

      await expect(
        service.createSeries({
          connectScope: seeded.connectScope,
          userId: seeded.user.id,
          fields: fieldsOf(seeded),
        }),
      ).rejects.toThrow(UnprocessableEntityException)
      expect(await seriesCount()).toBe(0)
    })

    it("deletes the series and its runs when a run cannot be started", async () => {
      const seeded = await seed({ recordCount: 2 })
      const removePendingJobsForRun = jest.spyOn(
        setup.module.get(EvaluationExtractionRunsService),
        "removePendingJobsForRun",
      )
      mockEnqueueExecuteRun
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error("Queue unavailable"))

      await expect(
        service.createSeries({
          connectScope: seeded.connectScope,
          userId: seeded.user.id,
          fields: fieldsOf(seeded),
        }),
      ).rejects.toThrow("Queue unavailable")
      expect(await seriesCount()).toBe(0)
      expect(await runCount()).toBe(0)
      // The jobs of the run that started are taken away with it.
      const firstRunId = mockEnqueueExecuteRun.mock.calls[0]?.[0].evaluationExtractionRunId
      expect(removePendingJobsForRun).toHaveBeenCalledWith(
        expect.objectContaining({ evaluationExtractionRunId: firstRunId }),
      )
    })
  })

  describe("getStability", () => {
    it("compares the scored fields of the completed runs and gives one page of rows", async () => {
      const seeded = await seed({ recordCount: 2 })
      const [steadyRecord, shakyRecord] = seeded.datasetRecords as [
        EvaluationExtractionDatasetRecord,
        EvaluationExtractionDatasetRecord,
      ]
      const { series, runs } = await seedSeriesWithRuns(seeded, [
        { status: "completed", summary: summaryOf(2, 2) },
        { status: "completed", summary: summaryOf(1, 2) },
        { status: "completed", summary: summaryOf(1, 2) },
        { status: "completed", summary: summaryOf(0, 0) },
      ])
      const shakyTitles = ["Product 2", "Product two", "Product 2"]
      for (const [index, run] of runs.slice(0, 3).entries()) {
        await saveRunRecord(seeded, run, steadyRecord, { status: "match", title: "Product 1" })
        await saveRunRecord(seeded, run, shakyRecord, {
          status: index === 0 ? "match" : "mismatch",
          title: shakyTitles[index],
        })
      }
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")

      const stability = await service.getStability({
        connectScope: seeded.connectScope,
        series: loaded,
        page: 0,
        limit: 1,
      })

      expect(stability.completedRuns).toBe(4)
      expect(stability.totalRuns).toBe(4)
      // The run with no record has no rate.
      expect(stability.figures).toEqual({
        average: 2 / 3,
        median: 0.5,
        min: 0.5,
        max: 1,
      })
      expect(stability.total).toBe(2)
      expect(stability.rows).toHaveLength(1)
      expect(stability.rows[0]?.key).toBe(shakyRecord.id)
      expect(stability.rows[0]?.varyingFields).toEqual(["title"])
      expect(stability.rows[0]?.datasetRecordData).toEqual({
        title: "Product 2",
        summary: "A sample summary",
      })
    })

    it("calls a record stable when its scored fields agree, whatever the others say", async () => {
      const seeded = await seed({ recordCount: 1 })
      const datasetRecord = seeded.datasetRecords[0] as EvaluationExtractionDatasetRecord
      const { series, runs } = await seedSeriesWithRuns(seeded, [
        { status: "completed", summary: summaryOf(1, 1) },
        { status: "completed", summary: summaryOf(1, 1) },
        { status: "running" },
      ])
      for (const run of runs.slice(0, 2)) {
        await saveRunRecord(seeded, run, datasetRecord, { status: "match", title: "Product 1" })
      }
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")

      const stability = await service.getStability({
        connectScope: seeded.connectScope,
        series: loaded,
        page: 0,
        limit: 50,
      })

      expect(stability.completedRuns).toBe(2)
      expect(stability.totalRuns).toBe(3)
      expect(stability.stableRecords).toBe(1)
      expect(stability.rows[0]?.isStable).toBe(true)
    })
  })

  describe("getRecordAcrossRuns", () => {
    it("gives the record of every run, in position order, none where a run lacks it", async () => {
      const seeded = await seed({ recordCount: 1 })
      const datasetRecord = seeded.datasetRecords[0] as EvaluationExtractionDatasetRecord
      const { series, runs } = await seedSeriesWithRuns(seeded, [
        { status: "completed" },
        { status: "pending" },
      ])
      const first = await saveRunRecord(seeded, runs[0] as EvaluationExtractionRun, datasetRecord, {
        status: "match",
        title: "Product 1",
      })
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")

      const entries = await service.getRecordAcrossRuns({
        connectScope: seeded.connectScope,
        series: loaded,
        key: datasetRecord.id,
      })

      expect(
        entries.map((entry) => [entry.position, entry.status, entry.record?.id ?? null]),
      ).toEqual([
        [1, "completed", first.id],
        [2, "pending", null],
      ])
      expect(entries[0]?.record?.evaluationExtractionDatasetRecord.data).toEqual(datasetRecord.data)

      const unknown = await service.getRecordAcrossRuns({
        connectScope: seeded.connectScope,
        series: loaded,
        key: "not-a-record",
      })
      expect(unknown.map((entry) => entry.record)).toEqual([null, null])
    })
  })

  describe("cancelSeries", () => {
    it("cancels the runs still pending or running and leaves a completed run as it is", async () => {
      const seeded = await seed({ recordCount: 1 })
      const { series, runs } = await seedSeriesWithRuns(seeded, [
        { status: "completed" },
        { status: "running" },
        { status: "pending" },
      ])
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")

      const cancelled = await service.cancelSeries({
        connectScope: seeded.connectScope,
        series: loaded,
      })

      expect(cancelled.runs.map((run) => run.status)).toEqual([
        "completed",
        "cancelled",
        "cancelled",
      ])
      expect(notifyRunStatusChanged).toHaveBeenCalledTimes(2)
      expect(notifyRunStatusChanged).toHaveBeenCalledWith(
        expect.objectContaining({ evaluationExtractionRunId: runs[2]?.id, status: "cancelled" }),
      )
      // A run not started yet loses its execute job, or the starter would fan it out.
      expect(mockRemovePendingExecuteRun.mock.calls.map(([runId]) => runId)).toEqual([
        runs[1]?.id,
        runs[2]?.id,
      ])
    })
  })

  describe("deleteSeries", () => {
    it("deletes the series, its runs and their records", async () => {
      const seeded = await seed({ recordCount: 1 })
      const { series, runs } = await seedSeriesWithRuns(seeded, [
        { status: "completed" },
        { status: "running" },
      ])
      for (const run of runs) {
        await saveRunRecord(
          seeded,
          run,
          seeded.datasetRecords[0] as EvaluationExtractionDatasetRecord,
          {
            status: "match",
          },
        )
      }

      await service.deleteSeries({ connectScope: seeded.connectScope, seriesId: series.id })

      expect(
        await repositories.evaluationExtractionRunSeriesRepository.count({ withDeleted: true }),
      ).toBe(0)
      expect(
        await repositories.evaluationExtractionRunRepository.count({ withDeleted: true }),
      ).toBe(0)
      expect(
        await repositories.evaluationExtractionRunRecordRepository.count({ withDeleted: true }),
      ).toBe(0)
    })

    it("answers not found for a series of another project", async () => {
      const seeded = await seed({ recordCount: 1 })
      const { series } = await seedSeriesWithRuns(seeded, [{ status: "completed" }])

      await expect(
        service.deleteSeries({
          connectScope: { ...seeded.connectScope, projectId: randomUUID() },
          seriesId: series.id,
        }),
      ).rejects.toThrow(NotFoundException)
      expect(await seriesCount()).toBe(1)
    })

    it("goes with the dataset when the dataset is deleted", async () => {
      const seeded = await seed({ recordCount: 1 })
      await seedSeriesWithRuns(seeded, [{ status: "completed" }, { status: "completed" }])

      await datasetsService.deleteDataset({
        connectScope: seeded.connectScope,
        datasetId: seeded.dataset.id,
      })

      expect(await seriesCount()).toBe(0)
      expect(await runCount()).toBe(0)
    })
  })

  describe("setDescription", () => {
    it("stores the description trimmed, and answers not found once the series is gone", async () => {
      const seeded = await seed({ recordCount: 1 })
      const { series } = await seedSeriesWithRuns(seeded, [{ status: "completed" }])
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")

      const updated = await service.setDescription({
        connectScope: seeded.connectScope,
        series: loaded,
        description: "  Checks the shorter titles  ",
      })
      expect(updated.description).toBe("Checks the shorter titles")

      await service.deleteSeries({ connectScope: seeded.connectScope, seriesId: series.id })
      await expect(
        service.setDescription({
          connectScope: seeded.connectScope,
          series: loaded,
          description: "Checks the titles",
        }),
      ).rejects.toThrow(NotFoundException)
    })
  })
})
