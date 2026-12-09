import { randomUUID } from "node:crypto"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { AGENT_DEFAULT_MODELS } from "@/domains/agents/settings/agent-models.service"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { evaluationConversationDatasetFactory } from "../datasets/evaluation-conversation-dataset.factory"
import { evaluationConversationDatasetRecordFactory } from "../datasets/records/evaluation-conversation-dataset-record.factory"
import { EvaluationConversationDatasetRecordRepository } from "../datasets/records/evaluation-conversation-dataset-record.repository"
import { evaluationConversationDatasetSubsetFactory } from "../datasets/subsets/evaluation-conversation-dataset-subset.factory"
import { evaluationJudgeInstructionFactory } from "../judge-instructions/evaluation-judge-instruction.factory"
import { EvaluationConversationRunRepository } from "../runs/evaluation-conversation-run.repository"
import { evaluationConversationRunSeriesFactory } from "./evaluation-conversation-run-series.factory"
import { EvaluationConversationRunSeriesRepository } from "./evaluation-conversation-run-series.repository"

describe("EvaluationConversationRunSeriesRepository", () => {
  let seriesRepository: EvaluationConversationRunSeriesRepository
  let runRepository: EvaluationConversationRunRepository
  let datasetRecordRepository: EvaluationConversationDatasetRecordRepository
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      providers: [
        EvaluationConversationRunSeriesRepository,
        EvaluationConversationRunRepository,
        EvaluationConversationDatasetRecordRepository,
      ],
    })
    seriesRepository = setup.module.get(EvaluationConversationRunSeriesRepository)
    runRepository = setup.module.get(EvaluationConversationRunRepository)
    datasetRecordRepository = setup.module.get(EvaluationConversationDatasetRecordRepository)
    repositories = setup.getAllRepositories()
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
  })

  const seed = async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      { agent: { name: "Helpful Assistant", type: "conversation" } },
    )
    const dataset = evaluationConversationDatasetFactory
      .transient({ organization, project })
      .build({ name: "My Dataset" })
    await repositories.evaluationConversationDatasetRepository.save(dataset)
    return {
      dataset,
      organization,
      project,
      agent,
      agentSettings,
      connectScope: { organizationId: organization.id, projectId: project.id },
    }
  }

  describe("series and their runs", () => {
    it("returns a series with its runs at the positions 1 to N", async () => {
      const { dataset, agent, agentSettings, connectScope } = await seed()
      const series = await seriesRepository.createSeries(connectScope, {
        evaluationConversationDatasetId: dataset.id,
        evaluationConversationDatasetSubsetId: null,
        agentId: agent.id,
        agentSettingsId: agentSettings.id,
        repetitions: 3,
        recordLimit: null,
        judgeModel: AGENT_DEFAULT_MODELS.judge,
        judgeInstructions: null,
        judgeInstructionId: null,
        description: null,
        createdById: null,
        datasetRecordIds: [],
      })
      await runRepository.createRunsOfSeries(
        connectScope,
        {
          evaluationConversationDatasetId: dataset.id,
          evaluationConversationDatasetSubsetId: null,
          agentId: agent.id,
          agentSettingsId: agentSettings.id,
          judgeModel: AGENT_DEFAULT_MODELS.judge,
          judgeInstructions: null,
          judgeInstructionId: null,
        },
        series.id,
        3,
      )

      const found = await seriesRepository.findOneWithRuns(connectScope, series.id)

      expect(found?.id).toBe(series.id)
      expect(found?.agentSettings.id).toBe(agentSettings.id)
      expect(found?.runs.map((run) => run.seriesPosition)).toEqual([1, 2, 3])
      expect(found?.runs.every((run) => run.status === "pending")).toBe(true)
      const listed = await seriesRepository.listWithRuns(connectScope)
      expect(listed).toHaveLength(1)
      expect(listed[0]?.runs.map((run) => run.seriesPosition)).toEqual([1, 2, 3])
      expect(listed[0]?.agentSettings.id).toBe(agentSettings.id)
      expect(listed[0]?.repetitions).toBe(series.repetitions)
      // A list does not need the records each series fixed, which may be many.
      expect(
        (listed[0] as unknown as Record<string, unknown> | undefined)?.datasetRecordIds,
      ).toBeUndefined()
    })

    it("does not return a series to another project", async () => {
      const { dataset, agent, agentSettings, connectScope } = await seed()
      const series = await seriesRepository.createSeries(connectScope, {
        evaluationConversationDatasetId: dataset.id,
        evaluationConversationDatasetSubsetId: null,
        agentId: agent.id,
        agentSettingsId: agentSettings.id,
        repetitions: 2,
        recordLimit: null,
        judgeModel: AGENT_DEFAULT_MODELS.judge,
        judgeInstructions: null,
        judgeInstructionId: null,
        description: null,
        createdById: null,
        datasetRecordIds: [],
      })

      const otherScope = { ...connectScope, projectId: randomUUID() }

      expect(await seriesRepository.findOneWithRuns(otherScope, series.id)).toBeNull()
      expect(await seriesRepository.listWithRuns(otherScope)).toEqual([])
    })
  })

  /** A series of the seed's project, with no run. */
  const seedSeries = async () => {
    const seeded = await seed()
    const series = await repositories.evaluationConversationRunSeriesRepository.save(
      evaluationConversationRunSeriesFactory
        .transient({
          organization: seeded.organization,
          project: seeded.project,
          agent: seeded.agent,
          agentSettings: seeded.agentSettings,
          evaluationConversationDataset: seeded.dataset,
        })
        .build({ description: "Before the change" }),
    )
    return { ...seeded, series }
  }

  describe("setDescription", () => {
    it("writes the description and keeps the time of change", async () => {
      const { series, connectScope } = await seedSeries()

      const isUpdated = await seriesRepository.setDescription(
        connectScope,
        series.id,
        "Checks the shorter greeting",
      )

      expect(isUpdated).toBe(true)
      const stored = await repositories.evaluationConversationRunSeriesRepository.findOneByOrFail({
        id: series.id,
      })
      expect(stored.description).toBe("Checks the shorter greeting")
      expect(stored.updatedAt).toEqual(series.updatedAt)
    })

    it("answers false for an unknown series", async () => {
      const { connectScope } = await seedSeries()

      expect(
        await seriesRepository.setDescription(connectScope, randomUUID(), "Checks the greeting"),
      ).toBe(false)
    })
  })

  describe("setJudgeInstruction", () => {
    it("points the series at saved instructions", async () => {
      const { series, organization, project, connectScope } = await seedSeries()
      const instruction = await repositories.evaluationJudgeInstructionRepository.save(
        evaluationJudgeInstructionFactory.transient({ organization, project }).build(),
      )

      await seriesRepository.setJudgeInstruction(connectScope, series.id, instruction.id)

      const stored = await repositories.evaluationConversationRunSeriesRepository.findOneByOrFail({
        id: series.id,
      })
      expect(stored.judgeInstructionId).toBe(instruction.id)
    })
  })

  describe("deleteOne", () => {
    it("deletes the series row for good", async () => {
      const { series, connectScope } = await seedSeries()

      expect(await seriesRepository.deleteOne(connectScope, series.id)).toBe(true)

      expect(
        await repositories.evaluationConversationRunSeriesRepository.findOne({
          where: { id: series.id },
          withDeleted: true,
        }),
      ).toBeNull()
    })

    it("answers false for an unknown series or one of another project", async () => {
      const { series, connectScope } = await seedSeries()

      expect(await seriesRepository.deleteOne(connectScope, randomUUID())).toBe(false)
      expect(
        await seriesRepository.deleteOne({ ...connectScope, projectId: randomUUID() }, series.id),
      ).toBe(false)
    })
  })

  describe("listRecordIdsInOrder", () => {
    it("returns the oldest records first, limited or not", async () => {
      const { dataset, organization, project, connectScope } = await seed()
      const baseTime = Date.now()
      const savedIds: string[] = []
      for (let index = 0; index < 3; index += 1) {
        const record = evaluationConversationDatasetRecordFactory
          .transient({ organization, project, evaluationConversationDataset: dataset })
          .build({ createdAt: new Date(baseTime + index * 1000) })
        await repositories.evaluationConversationDatasetRecordRepository.save(record)
        savedIds.push(record.id)
      }

      expect(
        await datasetRecordRepository.listRecordIdsInOrder(connectScope, {
          datasetId: dataset.id,
          subsetId: null,
          limit: 2,
        }),
      ).toEqual(savedIds.slice(0, 2))
      expect(
        await datasetRecordRepository.listRecordIdsInOrder(connectScope, {
          datasetId: dataset.id,
          subsetId: null,
          limit: null,
        }),
      ).toEqual(savedIds)
    })

    it("returns the records of a subset alone, as a run of that subset asks them", async () => {
      const { dataset, organization, project, connectScope } = await seed()
      const subset = await repositories.evaluationConversationDatasetSubsetRepository.save(
        evaluationConversationDatasetSubsetFactory
          .transient({ organization, project, evaluationConversationDataset: dataset })
          .build({ name: "Pricing" }),
      )
      const baseTime = Date.now()
      for (const [index, subsetId] of [subset.id, null, subset.id, subset.id].entries()) {
        await repositories.evaluationConversationDatasetRecordRepository.save(
          evaluationConversationDatasetRecordFactory
            .transient({ organization, project, evaluationConversationDataset: dataset })
            .build({
              evaluationConversationDatasetSubsetId: subsetId,
              createdAt: new Date(baseTime + index * 1000),
            }),
        )
      }

      for (const limit of [2, null]) {
        const runRecords = await datasetRecordRepository.findForRun(connectScope, {
          datasetId: dataset.id,
          subsetId: subset.id,
          limit,
        })
        expect(
          await datasetRecordRepository.listRecordIdsInOrder(connectScope, {
            datasetId: dataset.id,
            subsetId: subset.id,
            limit,
          }),
        ).toEqual(runRecords.map((record) => record.id))
      }
      expect(
        await datasetRecordRepository.listRecordIdsInOrder(connectScope, {
          datasetId: dataset.id,
          subsetId: subset.id,
          limit: null,
        }),
      ).toHaveLength(3)
    })
  })
})
