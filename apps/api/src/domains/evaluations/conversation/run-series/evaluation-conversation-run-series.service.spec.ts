import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, beforeEach } from "@jest/globals"
import { NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { type AllRepositories, clearTestDatabase } from "@/common/test/test-database"
import {
  setupTransactionalTestDatabase,
  teardownTestDatabase,
} from "@/common/test/test-transaction-manager"
import { AGENT_DEFAULT_MODELS } from "@/domains/agents/settings/agent-models.service"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { userFactory } from "@/domains/users/user.factory"
import { EvaluationsModule } from "../../evaluations.module"
import { evaluationConversationDatasetFactory } from "../datasets/evaluation-conversation-dataset.factory"
import { EvaluationConversationDatasetsService } from "../datasets/evaluation-conversation-datasets.service"
import type { EvaluationConversationDatasetRecord } from "../datasets/records/evaluation-conversation-dataset-record.entity"
import { evaluationConversationDatasetRecordFactory } from "../datasets/records/evaluation-conversation-dataset-record.factory"
import { evaluationJudgeInstructionFactory } from "../judge-instructions/evaluation-judge-instruction.factory"
import { EvaluationJudgeInstructionsService } from "../judge-instructions/evaluation-judge-instructions.service"
import type {
  EvaluationConversationRun,
  EvaluationConversationRunStatus,
  EvaluationConversationRunSummary,
} from "../runs/evaluation-conversation-run.entity"
import { evaluationConversationRunFactory } from "../runs/evaluation-conversation-run.factory"
import { EVALUATION_CONVERSATION_RUN_BATCH_SERVICE } from "../runs/evaluation-conversation-run-batch.interface"
import { EvaluationConversationRunStatusNotifierService } from "../runs/evaluation-conversation-run-status-notifier.service"
import { EvaluationConversationRunsService } from "../runs/evaluation-conversation-runs.service"
import { evaluationConversationRunRecordFactory } from "../runs/records/evaluation-conversation-run-record.factory"
import { evaluationConversationRunSeriesFactory } from "./evaluation-conversation-run-series.factory"
import { EvaluationConversationRunSeriesService } from "./evaluation-conversation-run-series.service"

describe("EvaluationConversationRunSeriesService", () => {
  let service: EvaluationConversationRunSeriesService
  let datasetsService: EvaluationConversationDatasetsService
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
        moduleBuilder.overrideProvider(EVALUATION_CONVERSATION_RUN_BATCH_SERVICE).useValue({
          enqueueExecuteRun: mockEnqueueExecuteRun,
          removePendingExecuteRun: mockRemovePendingExecuteRun,
          enqueueRunRecords: jest.fn().mockResolvedValue(undefined),
          retryRunRecords: jest.fn().mockResolvedValue(undefined),
          removePendingRunRecords: mockRemovePendingRunRecords,
        }),
    })
    repositories = setup.getAllRepositories()
    service = setup.module.get(EvaluationConversationRunSeriesService)
    datasetsService = setup.module.get(EvaluationConversationDatasetsService)
    notifyRunStatusChanged = jest.spyOn(
      setup.module.get(EvaluationConversationRunStatusNotifierService),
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
      setup.module.get(EvaluationConversationRunStatusNotifierService),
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

  /** A conversation agent, its dataset of `recordCount` records, the oldest first, and a user. */
  const seed = async ({ recordCount }: { recordCount: number }) => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      { agent: { name: "Helpful Assistant", type: "conversation" } },
    )
    const user = await repositories.userRepository.save(userFactory.build())
    const dataset = await repositories.evaluationConversationDatasetRepository.save(
      evaluationConversationDatasetFactory.transient({ organization, project }).build(),
    )
    const baseTime = Date.now()
    const datasetRecords: EvaluationConversationDatasetRecord[] = []
    for (let index = 0; index < recordCount; index += 1) {
      datasetRecords.push(
        await repositories.evaluationConversationDatasetRecordRepository.save(
          evaluationConversationDatasetRecordFactory
            .transient({ organization, project, evaluationConversationDataset: dataset })
            .build({ createdAt: new Date(baseTime + index * 1000) }),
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
    evaluationConversationDatasetId: seeded.dataset.id,
    agentId: seeded.agent.id,
    agentSettingsId: seeded.agentSettings.id,
    judgeModel: AGENT_DEFAULT_MODELS.judge,
    judgeInstructions: null,
    startedFrom: null,
    description: "  Checks the greeting  ",
    repetitions: 3,
    recordLimit: null,
  })

  /** A series of the seed's dataset with one run per given status, at the positions 1 to N. */
  const seedSeriesWithRuns = async (
    seeded: Seeded,
    runs: { status: EvaluationConversationRunStatus; averageScore?: number | null }[],
  ) => {
    const { organization, project, agent, agentSettings, dataset, datasetRecords } = seeded
    const series = await repositories.evaluationConversationRunSeriesRepository.save(
      evaluationConversationRunSeriesFactory
        .transient({
          organization,
          project,
          agent,
          agentSettings,
          evaluationConversationDataset: dataset,
        })
        .build({
          repetitions: runs.length,
          datasetRecordIds: datasetRecords.map((record) => record.id),
        }),
    )
    const savedRuns: EvaluationConversationRun[] = []
    for (const [index, run] of runs.entries()) {
      const summary: EvaluationConversationRunSummary | null =
        run.averageScore === undefined
          ? null
          : { total: 2, graded: 2, errors: 0, running: 0, averageScore: run.averageScore }
      savedRuns.push(
        await repositories.evaluationConversationRunRepository.save(
          evaluationConversationRunFactory
            .transient({
              organization,
              project,
              agent,
              agentSettings,
              evaluationConversationDataset: dataset,
            })
            .build({
              seriesId: series.id,
              seriesPosition: index + 1,
              status: run.status,
              summary,
            }),
        ),
      )
    }
    return { series, runs: savedRuns }
  }

  const saveRunRecord = (
    seeded: Seeded,
    run: EvaluationConversationRun,
    datasetRecord: EvaluationConversationDatasetRecord,
    fields: { status: "graded" | "error" | "running"; score?: number | null },
  ) =>
    repositories.evaluationConversationRunRecordRepository.save(
      evaluationConversationRunRecordFactory
        .transient({
          organization: seeded.organization,
          project: seeded.project,
          evaluationConversationRun: run,
          evaluationConversationDatasetRecord: datasetRecord,
        })
        .build({ status: fields.status, score: fields.score ?? null }),
    )

  const seriesCount = () => repositories.evaluationConversationRunSeriesRepository.count()
  const runCount = () => repositories.evaluationConversationRunRepository.count()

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
      expect(series.description).toBe("Checks the greeting")
      expect(series.createdById).toBe(seeded.user.id)
      expect(series.agentSettings.id).toBe(seeded.agentSettings.id)
      expect(series.runs.map((run) => run.seriesPosition)).toEqual([1, 2, 3])
      expect(series.runs.every((run) => run.status === "pending")).toBe(true)
      expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(3)
      for (const run of series.runs) {
        expect(mockEnqueueExecuteRun).toHaveBeenCalledWith({
          evaluationConversationRunId: run.id,
          organizationId: seeded.organization.id,
          projectId: seeded.project.id,
          recordLimit: null,
          datasetRecordIds: firstTwoIds,
        })
      }
    })

    it("points the series and all its runs at the saved instructions it started from", async () => {
      const seeded = await seed({ recordCount: 1 })
      const instruction = await repositories.evaluationJudgeInstructionRepository.save(
        evaluationJudgeInstructionFactory
          .transient({ organization: seeded.organization, project: seeded.project })
          .build({ content: "Accept an answer that names the right plan." }),
      )

      const series = await service.createSeries({
        connectScope: seeded.connectScope,
        userId: seeded.user.id,
        fields: {
          ...fieldsOf(seeded),
          judgeInstructions: "Accept an answer that names the right plan.",
          startedFrom: instruction,
        },
      })

      expect(series.judgeInstructionId).toBe(instruction.id)
      expect(series.runs.map((run) => run.judgeInstructionId)).toEqual([
        instruction.id,
        instruction.id,
        instruction.id,
      ])
    })

    it("saves changed instructions once and points the series and all its runs at them", async () => {
      const seeded = await seed({ recordCount: 1 })
      const instruction = await repositories.evaluationJudgeInstructionRepository.save(
        evaluationJudgeInstructionFactory
          .transient({ organization: seeded.organization, project: seeded.project })
          .build({ content: "Accept an answer that names the right plan." }),
      )

      const series = await service.createSeries({
        connectScope: seeded.connectScope,
        userId: seeded.user.id,
        fields: {
          ...fieldsOf(seeded),
          judgeInstructions: "Accept only an answer that names the plan and its price.",
          startedFrom: instruction,
        },
      })

      expect(await repositories.evaluationJudgeInstructionRepository.count()).toBe(2)
      expect(series.judgeInstructionId).not.toBeNull()
      expect(series.judgeInstructionId).not.toBe(instruction.id)
      expect(new Set(series.runs.map((run) => run.judgeInstructionId))).toEqual(
        new Set([series.judgeInstructionId]),
      )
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
      expect(mockEnqueueExecuteRun).not.toHaveBeenCalled()
    })

    it("refuses an agent that is not a conversation agent, and creates nothing", async () => {
      const seeded = await seed({ recordCount: 1 })
      await repositories.agentRepository.update(seeded.agent.id, { type: "extraction" })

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
      // The job of the run that started is taken away with it.
      const firstRunId = mockEnqueueExecuteRun.mock.calls[0]?.[0].evaluationConversationRunId
      expect(mockRemovePendingExecuteRun).toHaveBeenCalledWith(firstRunId)
    })

    it("deletes the series and its runs when its judge instructions cannot be linked", async () => {
      const seeded = await seed({ recordCount: 1 })
      const instruction = await repositories.evaluationJudgeInstructionRepository.save(
        evaluationJudgeInstructionFactory
          .transient({ organization: seeded.organization, project: seeded.project })
          .build({ content: "Accept an answer that names the right plan." }),
      )
      jest
        .spyOn(setup.module.get(EvaluationJudgeInstructionsService), "linkNewRun")
        .mockRejectedValueOnce(new Error("Database unavailable"))

      await expect(
        service.createSeries({
          connectScope: seeded.connectScope,
          userId: seeded.user.id,
          fields: {
            ...fieldsOf(seeded),
            judgeInstructions: "Accept an answer that names the right plan.",
            startedFrom: instruction,
          },
        }),
      ).rejects.toThrow("Database unavailable")
      expect(await seriesCount()).toBe(0)
      expect(await runCount()).toBe(0)
      expect(mockEnqueueExecuteRun).not.toHaveBeenCalled()
    })

    it("throws the error of the create when the clean-up fails too", async () => {
      const seeded = await seed({ recordCount: 1 })
      mockEnqueueExecuteRun.mockRejectedValueOnce(new Error("Queue unavailable"))
      jest.spyOn(service, "deleteSeries").mockRejectedValueOnce(new Error("Clean-up failed"))

      await expect(
        service.createSeries({
          connectScope: seeded.connectScope,
          userId: seeded.user.id,
          fields: fieldsOf(seeded),
        }),
      ).rejects.toThrow("Queue unavailable")
    })
  })

  describe("getSeries and listSeries", () => {
    it("reads the series of the scope only", async () => {
      const seeded = await seed({ recordCount: 1 })
      const { series } = await seedSeriesWithRuns(seeded, [
        { status: "completed" },
        { status: "running" },
      ])

      const found = await service.getSeries(seeded.connectScope, series.id)

      expect(found?.runs.map((run) => run.seriesPosition)).toEqual([1, 2])
      expect(await service.listSeries(seeded.connectScope)).toHaveLength(1)
      const otherScope = { ...seeded.connectScope, projectId: randomUUID() }
      expect(await service.getSeries(otherScope, series.id)).toBeNull()
      expect(await service.listSeries(otherScope)).toEqual([])
    })
  })

  describe("getStability", () => {
    it("compares the records of the completed runs and gives one page of rows", async () => {
      const seeded = await seed({ recordCount: 2 })
      const [steadyRecord, shakyRecord] = seeded.datasetRecords as [
        EvaluationConversationDatasetRecord,
        EvaluationConversationDatasetRecord,
      ]
      const { series, runs } = await seedSeriesWithRuns(seeded, [
        { status: "completed", averageScore: 4.5 },
        { status: "completed", averageScore: 3 },
        { status: "completed", averageScore: 4 },
        { status: "running" },
      ])
      const shakyScores = [5, 2, 4]
      for (const [index, run] of runs.slice(0, 3).entries()) {
        await saveRunRecord(seeded, run, steadyRecord, { status: "graded", score: 4 })
        await saveRunRecord(seeded, run, shakyRecord, {
          status: "graded",
          score: shakyScores[index],
        })
      }
      // The running run's record is not compared.
      await saveRunRecord(seeded, runs[3] as EvaluationConversationRun, steadyRecord, {
        status: "running",
      })
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")

      const stability = await service.getStability({
        connectScope: seeded.connectScope,
        series: loaded,
        page: 0,
        limit: 1,
      })

      expect(stability.completedRuns).toBe(3)
      expect(stability.totalRuns).toBe(4)
      expect(stability.figures).toEqual({
        average: 3.8333333333333335,
        median: 4,
        min: 3,
        max: 4.5,
      })
      expect(stability.stableRecords).toBe(1)
      expect(stability.totalRecords).toBe(2)
      expect(stability.total).toBe(2)
      expect(stability.page).toBe(0)
      expect(stability.limit).toBe(1)
      expect(stability.rows).toHaveLength(1)
      expect(stability.rows[0]?.key).toBe(shakyRecord.id)
      expect(stability.rows[0]?.scores.map((score) => score.score)).toEqual([5, 2, 4])

      const secondPage = await service.getStability({
        connectScope: seeded.connectScope,
        series: loaded,
        page: 1,
        limit: 1,
      })
      expect(secondPage.rows[0]?.key).toBe(steadyRecord.id)
      expect(secondPage.rows[0]?.isStable).toBe(true)
    })

    it("calls no record stable below two completed runs", async () => {
      const seeded = await seed({ recordCount: 1 })
      const { series, runs } = await seedSeriesWithRuns(seeded, [
        { status: "completed", averageScore: 4 },
        { status: "cancelled" },
      ])
      await saveRunRecord(
        seeded,
        runs[0] as EvaluationConversationRun,
        seeded.datasetRecords[0] as EvaluationConversationDatasetRecord,
        {
          status: "graded",
          score: 4,
        },
      )
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")

      const stability = await service.getStability({
        connectScope: seeded.connectScope,
        series: loaded,
        page: 0,
        limit: 50,
      })

      expect(stability.completedRuns).toBe(1)
      expect(stability.stableRecords).toBeNull()
      expect(stability.rows.map((row) => row.isStable)).toEqual([null])
    })
  })

  describe("getRecordAcrossRuns", () => {
    it("gives the record of every run, in position order, none where a run lacks it", async () => {
      const seeded = await seed({ recordCount: 1 })
      const datasetRecord = seeded.datasetRecords[0] as EvaluationConversationDatasetRecord
      const { series, runs } = await seedSeriesWithRuns(seeded, [
        { status: "completed" },
        { status: "completed" },
        { status: "pending" },
      ])
      const first = await saveRunRecord(
        seeded,
        runs[0] as EvaluationConversationRun,
        datasetRecord,
        {
          status: "graded",
          score: 5,
        },
      )
      const second = await saveRunRecord(
        seeded,
        runs[1] as EvaluationConversationRun,
        datasetRecord,
        {
          status: "error",
        },
      )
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
        [2, "completed", second.id],
        [3, "pending", null],
      ])
    })

    it("finds the record of a deleted dataset record by what it asked", async () => {
      const seeded = await seed({ recordCount: 1 })
      const datasetRecord = seeded.datasetRecords[0] as EvaluationConversationDatasetRecord
      const { series, runs } = await seedSeriesWithRuns(seeded, [
        { status: "completed" },
        { status: "completed" },
      ])
      const first = await saveRunRecord(
        seeded,
        runs[0] as EvaluationConversationRun,
        datasetRecord,
        {
          status: "graded",
          score: 5,
        },
      )
      const second = await saveRunRecord(
        seeded,
        runs[1] as EvaluationConversationRun,
        datasetRecord,
        {
          status: "graded",
          score: 4,
        },
      )
      await repositories.evaluationConversationDatasetRecordRepository.delete(datasetRecord.id)
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")
      const stability = await service.getStability({
        connectScope: seeded.connectScope,
        series: loaded,
        page: 0,
        limit: 50,
      })
      const key = stability.rows[0]?.key ?? ""
      expect(key.startsWith("deleted:")).toBe(true)

      const entries = await service.getRecordAcrossRuns({
        connectScope: seeded.connectScope,
        series: loaded,
        key,
      })

      expect(entries.map((entry) => entry.record?.id ?? null)).toEqual([first.id, second.id])
    })

    it("gives no record for a key no run holds", async () => {
      const seeded = await seed({ recordCount: 1 })
      const { series } = await seedSeriesWithRuns(seeded, [{ status: "completed" }])
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")

      for (const key of [randomUUID(), "not-a-record"]) {
        const entries = await service.getRecordAcrossRuns({
          connectScope: seeded.connectScope,
          series: loaded,
          key,
        })
        expect(entries.map((entry) => entry.record)).toEqual([null])
      }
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
      expect(mockRemovePendingExecuteRun).toHaveBeenCalledTimes(2)
      expect(notifyRunStatusChanged).toHaveBeenCalledTimes(2)
      expect(notifyRunStatusChanged).toHaveBeenCalledWith(
        expect.objectContaining({ evaluationConversationRunId: runs[1]?.id, status: "cancelled" }),
      )
    })

    it("cancels the runs even when their pending jobs cannot be removed", async () => {
      const seeded = await seed({ recordCount: 1 })
      const { series } = await seedSeriesWithRuns(seeded, [{ status: "running" }])
      mockRemovePendingExecuteRun.mockRejectedValue(new Error("Queue unavailable"))
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")

      const cancelled = await service.cancelSeries({
        connectScope: seeded.connectScope,
        series: loaded,
      })

      expect(cancelled.runs.map((run) => run.status)).toEqual(["cancelled"])
    })

    it("cancels the other runs when one fails, then throws its error", async () => {
      const seeded = await seed({ recordCount: 1 })
      const { series, runs } = await seedSeriesWithRuns(seeded, [
        { status: "running" },
        { status: "running" },
        { status: "pending" },
      ])
      const runsService = setup.module.get(EvaluationConversationRunsService)
      const markRunCancelled = runsService.markRunCancelled.bind(runsService)
      jest.spyOn(runsService, "markRunCancelled").mockImplementation(async (params) => {
        if (params.evaluationConversationRun.id === runs[0]?.id) throw new Error("Lock timeout")
        return markRunCancelled(params)
      })
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")

      await expect(
        service.cancelSeries({ connectScope: seeded.connectScope, series: loaded }),
      ).rejects.toThrow("Lock timeout")

      const after = await service.getSeries(seeded.connectScope, series.id)
      expect(after?.runs.map((run) => run.status)).toEqual(["running", "cancelled", "cancelled"])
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
          seeded.datasetRecords[0] as EvaluationConversationDatasetRecord,
          {
            status: "graded",
            score: 4,
          },
        )
      }

      await service.deleteSeries({ connectScope: seeded.connectScope, seriesId: series.id })

      expect(
        await repositories.evaluationConversationRunSeriesRepository.count({ withDeleted: true }),
      ).toBe(0)
      expect(
        await repositories.evaluationConversationRunRepository.count({ withDeleted: true }),
      ).toBe(0)
      expect(
        await repositories.evaluationConversationRunRecordRepository.count({ withDeleted: true }),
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
    it("stores the description trimmed and returns the series with it", async () => {
      const seeded = await seed({ recordCount: 1 })
      const { series } = await seedSeriesWithRuns(seeded, [{ status: "completed" }])
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")

      const updated = await service.setDescription({
        connectScope: seeded.connectScope,
        series: loaded,
        description: "  Checks the shorter greeting  ",
      })

      expect(updated.description).toBe("Checks the shorter greeting")
      expect(
        (
          await repositories.evaluationConversationRunSeriesRepository.findOneByOrFail({
            id: series.id,
          })
        ).description,
      ).toBe("Checks the shorter greeting")
    })

    it("answers not found for a series deleted since it was loaded", async () => {
      const seeded = await seed({ recordCount: 1 })
      const { series } = await seedSeriesWithRuns(seeded, [{ status: "completed" }])
      const loaded = await service.getSeries(seeded.connectScope, series.id)
      if (!loaded) throw new Error("The series is not there")
      await service.deleteSeries({ connectScope: seeded.connectScope, seriesId: series.id })

      await expect(
        service.setDescription({
          connectScope: seeded.connectScope,
          series: loaded,
          description: "Checks the shorter greeting",
        }),
      ).rejects.toThrow(NotFoundException)
    })
  })
})
