import { randomUUID } from "node:crypto"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { evaluationExtractionDatasetFactory } from "../datasets/evaluation-extraction-dataset.factory"
import { evaluationExtractionDatasetRecordFactory } from "../datasets/records/evaluation-extraction-dataset-record.factory"
import { EvaluationExtractionDatasetRecordRepository } from "../datasets/records/evaluation-extraction-dataset-record.repository"
import { EvaluationExtractionRunRepository } from "../runs/evaluation-extraction-run.repository"
import { evaluationExtractionRunSeriesFactory } from "./evaluation-extraction-run-series.factory"
import { EvaluationExtractionRunSeriesRepository } from "./evaluation-extraction-run-series.repository"

describe("EvaluationExtractionRunSeriesRepository", () => {
  let seriesRepository: EvaluationExtractionRunSeriesRepository
  let runRepository: EvaluationExtractionRunRepository
  let datasetRecordRepository: EvaluationExtractionDatasetRecordRepository
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      providers: [
        EvaluationExtractionRunSeriesRepository,
        EvaluationExtractionRunRepository,
        EvaluationExtractionDatasetRecordRepository,
      ],
    })
    seriesRepository = setup.module.get(EvaluationExtractionRunSeriesRepository)
    runRepository = setup.module.get(EvaluationExtractionRunRepository)
    datasetRecordRepository = setup.module.get(EvaluationExtractionDatasetRecordRepository)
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
      { agent: { name: "Helpful Assistant", type: "extraction" } },
    )
    const dataset = evaluationExtractionDatasetFactory
      .transient({ organization, project })
      .build({ name: "My Dataset" })
    await repositories.evaluationExtractionDatasetRepository.save(dataset)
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
        evaluationExtractionDatasetId: dataset.id,
        agentId: agent.id,
        agentSettingsId: agentSettings.id,
        repetitions: 3,
        recordLimit: null,
        description: null,
        createdById: null,
        keyMapping: [],
        datasetRecordIds: [],
      })
      await runRepository.createRunsOfSeries(
        connectScope,
        {
          evaluationExtractionDatasetId: dataset.id,
          agentId: agent.id,
          agentSettingsId: agentSettings.id,
          keyMapping: [],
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
        evaluationExtractionDatasetId: dataset.id,
        agentId: agent.id,
        agentSettingsId: agentSettings.id,
        repetitions: 2,
        recordLimit: null,
        description: null,
        createdById: null,
        keyMapping: [],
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
    const series = await repositories.evaluationExtractionRunSeriesRepository.save(
      evaluationExtractionRunSeriesFactory
        .transient({
          organization: seeded.organization,
          project: seeded.project,
          agent: seeded.agent,
          agentSettings: seeded.agentSettings,
          evaluationExtractionDataset: seeded.dataset,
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
        "Checks the shorter summary",
      )

      expect(isUpdated).toBe(true)
      const stored = await repositories.evaluationExtractionRunSeriesRepository.findOneByOrFail({
        id: series.id,
      })
      expect(stored.description).toBe("Checks the shorter summary")
      expect(stored.updatedAt).toEqual(series.updatedAt)
    })

    it("answers false for an unknown series", async () => {
      const { connectScope } = await seedSeries()

      expect(
        await seriesRepository.setDescription(connectScope, randomUUID(), "Checks the summary"),
      ).toBe(false)
    })
  })

  describe("deleteOne", () => {
    it("deletes the series row for good", async () => {
      const { series, connectScope } = await seedSeries()

      expect(await seriesRepository.deleteOne(connectScope, series.id)).toBe(true)

      expect(
        await repositories.evaluationExtractionRunSeriesRepository.findOne({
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
        const record = evaluationExtractionDatasetRecordFactory
          .transient({ organization, project, evaluationExtractionDataset: dataset })
          .build({ createdAt: new Date(baseTime + index * 1000) })
        await repositories.evaluationExtractionDatasetRecordRepository.save(record)
        savedIds.push(record.id)
      }

      expect(
        await datasetRecordRepository.listRecordIdsInOrder(connectScope, dataset.id, 2),
      ).toEqual(savedIds.slice(0, 2))
      expect(
        await datasetRecordRepository.listRecordIdsInOrder(connectScope, dataset.id, null),
      ).toEqual(savedIds)
    })
  })
})
