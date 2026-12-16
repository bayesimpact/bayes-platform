import { randomUUID } from "node:crypto"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { TransactionService } from "@/common/transaction/transaction.service"
import { createOrganizationWithProject } from "@/domains/organizations/organization.factory"
import { evaluationConversationDatasetFactory } from "../evaluation-conversation-dataset.factory"
import { EvaluationConversationDatasetRecordRepository } from "../records/evaluation-conversation-dataset-record.repository"
import { evaluationConversationDatasetSubsetFactory } from "./evaluation-conversation-dataset-subset.factory"
import {
  EvaluationConversationDatasetSubsetRepository,
  isSubsetForeignKeyViolation,
} from "./evaluation-conversation-dataset-subset.repository"

describe("EvaluationConversationDatasetSubsetRepository", () => {
  let subsetRepository: EvaluationConversationDatasetSubsetRepository
  let recordRepository: EvaluationConversationDatasetRecordRepository
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      providers: [
        EvaluationConversationDatasetSubsetRepository,
        EvaluationConversationDatasetRecordRepository,
      ],
    })
    subsetRepository = setup.module.get(EvaluationConversationDatasetSubsetRepository)
    recordRepository = setup.module.get(EvaluationConversationDatasetRecordRepository)
    repositories = setup.getAllRepositories()
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
  })

  const createDataset = async () => {
    const { organization, project } = await createOrganizationWithProject(repositories)
    const dataset = await repositories.evaluationConversationDatasetRepository.save(
      evaluationConversationDatasetFactory.transient({ organization, project }).build(),
    )
    const connectScope = { organizationId: organization.id, projectId: project.id }
    return { organization, project, dataset, connectScope }
  }

  describe("isSubsetForeignKeyViolation", () => {
    it("recognizes a record written to a subset deleted meanwhile", async () => {
      const { dataset, connectScope } = await createDataset()

      const error = await recordRepository
        .createRecords(connectScope, {
          datasetId: dataset.id,
          subsetId: randomUUID(),
          origin: "manual",
          records: [{ input: "Hello?", expectedOutput: "Hi." }],
        })
        .then(
          () => null,
          (reason: unknown) => reason,
        )

      expect(isSubsetForeignKeyViolation(error)).toBe(true)
    })

    it("does not take another error for one", () => {
      expect(isSubsetForeignKeyViolation(new Error("Something else"))).toBe(false)
    })
  })

  describe("lockOneOfDataset", () => {
    it("locks a subset of the dataset, and finds none of another dataset", async () => {
      const { organization, project, dataset, connectScope } = await createDataset()
      const otherDataset = await repositories.evaluationConversationDatasetRepository.save(
        evaluationConversationDatasetFactory.transient({ organization, project }).build(),
      )
      const subset = await repositories.evaluationConversationDatasetSubsetRepository.save(
        evaluationConversationDatasetSubsetFactory
          .transient({ organization, project, evaluationConversationDataset: dataset })
          .build(),
      )

      await setup.module.get(TransactionService).run(async () => {
        expect(
          await subsetRepository.lockOneOfDataset(connectScope, {
            datasetId: dataset.id,
            subsetId: subset.id,
          }),
        ).toBe(true)
        expect(
          await subsetRepository.lockOneOfDataset(connectScope, {
            datasetId: otherDataset.id,
            subsetId: subset.id,
          }),
        ).toBe(false)
      })
    })
  })
})
