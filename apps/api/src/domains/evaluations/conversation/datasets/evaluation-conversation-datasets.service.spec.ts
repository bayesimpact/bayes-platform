import { AgentModel } from "@bayes-platform/api-contracts"
import { NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { clearTestDatabase } from "@/common/test/test-database"
import {
  setupTransactionalTestDatabase,
  teardownTestDatabase,
} from "@/common/test/test-transaction-manager"
import { createRunWithConversationDataset } from "@/domains/evaluations/conversation/runs/e2e-tests/conversation-dataset.helpers"
import { EvaluationsModule } from "@/domains/evaluations/evaluations.module"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { projectFactory } from "@/domains/projects/project.factory"
import { evaluationConversationDatasetFactory } from "./evaluation-conversation-dataset.factory"
import { EvaluationConversationDatasetsService } from "./evaluation-conversation-datasets.service"
import { evaluationConversationDatasetRecordFactory } from "./records/evaluation-conversation-dataset-record.factory"

describe("EvaluationConversationDatasetsService", () => {
  let service: EvaluationConversationDatasetsService
  let setup: Awaited<ReturnType<typeof setupTransactionalTestDatabase>>
  let repositories: ReturnType<
    Awaited<ReturnType<typeof setupTransactionalTestDatabase>>["getAllRepositories"]
  >

  beforeAll(async () => {
    setup = await setupTransactionalTestDatabase({ additionalImports: [EvaluationsModule] })
    repositories = setup.getAllRepositories()
    service = setup.module.get(EvaluationConversationDatasetsService)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
  })

  afterAll(async () => {
    await teardownTestDatabase(setup)
  })

  /** A project with a dataset of three records and a run on it. */
  const createContext = async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        agent: { type: "conversation" },
        agentSettings: { model: AgentModel._Mock },
      },
    )
    const { dataset, run } = await createRunWithConversationDataset({
      getRepository: setup.getRepository,
      organization,
      project,
      agent,
      agentSettings,
    })
    const connectScope: RequiredConnectScope = {
      organizationId: organization.id,
      projectId: project.id,
    }
    return { organization, project, connectScope, dataset, run }
  }

  const recordsOf = (datasetId: string) =>
    repositories.evaluationConversationDatasetRecordRepository.find({
      where: { evaluationConversationDatasetId: datasetId },
      order: { createdAt: "ASC", id: "ASC" },
    })

  describe("duplicateDataset", () => {
    it("copies the records under a new name, and leaves the runs with the original", async () => {
      const { connectScope, dataset, run } = await createContext()
      const original = await recordsOf(dataset.id)
      await repositories.evaluationConversationDatasetRecordRepository.update(original[0]!.id, {
        comment: "The reference answer of the support team.",
      })

      const copy = await service.duplicateDataset({
        connectScope,
        datasetId: dataset.id,
        name: "Conversation Test Dataset (copy)",
      })

      expect(copy).toMatchObject({ ...connectScope, name: "Conversation Test Dataset (copy)" })
      expect(copy.id).not.toBe(dataset.id)
      const copied = await recordsOf(copy.id)
      expect(
        copied.map(({ input, expectedOutput, comment }) => ({ input, expectedOutput, comment })),
      ).toEqual([
        {
          input: original[0]!.input,
          expectedOutput: original[0]!.expectedOutput,
          comment: "The reference answer of the support team.",
        },
        ...original
          .slice(1)
          .map(({ input, expectedOutput }) => ({ input, expectedOutput, comment: null })),
      ])
      expect(copied.every((record) => !original.some((source) => source.id === record.id))).toBe(
        true,
      )
      expect(await recordsOf(dataset.id)).toHaveLength(original.length)
      const runs = await repositories.evaluationConversationRunRepository.find({})
      expect(runs.map((candidate) => candidate.evaluationConversationDatasetId)).toEqual([
        dataset.id,
      ])
      expect(runs[0]!.id).toBe(run.id)
    })

    it("keeps the order of records added at the same time", async () => {
      const { organization, project, connectScope } = await createContext()
      const dataset = await repositories.evaluationConversationDatasetRepository.save(
        evaluationConversationDatasetFactory.transient({ organization, project }).build(),
      )
      const addedAt = new Date("2026-11-01T10:00:00Z")
      const saved = await repositories.evaluationConversationDatasetRecordRepository.save(
        ["First", "Second", "Third", "Fourth"].map((input) =>
          evaluationConversationDatasetRecordFactory
            .transient({ organization, project, evaluationConversationDataset: dataset })
            .build({ input, createdAt: addedAt }),
        ),
      )
      const originalOrder = (await recordsOf(dataset.id)).map((record) => record.input)
      expect(saved).toHaveLength(4)

      const copy = await service.duplicateDataset({
        connectScope,
        datasetId: dataset.id,
        name: "Copy",
      })

      expect((await recordsOf(copy.id)).map((record) => record.input)).toEqual(originalOrder)
    })

    it("copies an empty dataset", async () => {
      const { organization, project, connectScope } = await createContext()
      const dataset = await repositories.evaluationConversationDatasetRepository.save(
        evaluationConversationDatasetFactory.transient({ organization, project }).build(),
      )

      const copy = await service.duplicateDataset({
        connectScope,
        datasetId: dataset.id,
        name: "Copy",
      })

      expect(await recordsOf(copy.id)).toEqual([])
    })

    it("does not find a dataset of another project", async () => {
      const { organization, dataset } = await createContext()
      const otherProject = await repositories.projectRepository.save(
        projectFactory.transient({ organization }).build(),
      )

      await expect(
        service.duplicateDataset({
          connectScope: { organizationId: organization.id, projectId: otherProject.id },
          datasetId: dataset.id,
          name: "Copy",
        }),
      ).rejects.toBeInstanceOf(NotFoundException)
      expect(await repositories.evaluationConversationDatasetRepository.count()).toBe(1)
    })

    it("refuses a blank name", async () => {
      const { connectScope, dataset } = await createContext()

      await expect(
        service.duplicateDataset({ connectScope, datasetId: dataset.id, name: "  " }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException)
      expect(await repositories.evaluationConversationDatasetRepository.count()).toBe(1)
    })
  })
})
