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
import { EvaluationConversationRunRepository } from "../runs/evaluation-conversation-run.repository"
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
      const positions = (found?.runs ?? [])
        .map((run) => run.seriesPosition)
        .sort((first, second) => (first ?? 0) - (second ?? 0))
      expect(positions).toEqual([1, 2, 3])
      expect(found?.runs.every((run) => run.status === "pending")).toBe(true)
      expect(await seriesRepository.listWithRuns(connectScope)).toHaveLength(1)
    })

    it("does not return a series to another project", async () => {
      const { dataset, agent, agentSettings, connectScope } = await seed()
      const series = await seriesRepository.createSeries(connectScope, {
        evaluationConversationDatasetId: dataset.id,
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
        await datasetRecordRepository.listRecordIdsInOrder(connectScope, dataset.id, 2),
      ).toEqual(savedIds.slice(0, 2))
      expect(
        await datasetRecordRepository.listRecordIdsInOrder(connectScope, dataset.id, null),
      ).toEqual(savedIds)
    })
  })
})
