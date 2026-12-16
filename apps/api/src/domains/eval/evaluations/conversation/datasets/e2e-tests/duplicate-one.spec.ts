import { randomUUID } from "node:crypto"
import { EvalConversationDatasetsRoutes } from "@bayes-platform/eval-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import { bindExpectActivityCreated } from "@/common/test/activity-test.helpers"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { evaluationConversationDatasetFactory } from "@/domains/evaluations/conversation/datasets/evaluation-conversation-dataset.factory"
import { evaluationConversationDatasetRecordFactory } from "@/domains/evaluations/conversation/datasets/records/evaluation-conversation-dataset-record.factory"
import { evaluationConversationRunFactory } from "@/domains/evaluations/conversation/runs/evaluation-conversation-run.factory"
import {
  createOrganizationWithAgent,
  OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
} from "@/domains/organizations/organization.factory"
import { setupUserGuardForTesting } from "../../../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../../../test/rbac-test.helpers"
import { expectResponse } from "../../../../../../../test/request"
import {
  expectSchemaResponse,
  type SchemaRequester,
  testSchemaRequester,
} from "../../../../../../../test/schema-request"
import { EvalModule } from "../../../../eval.module"

describe("Evaluation conversation datasets - duplicateOne", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let expectActivityCreated: ReturnType<typeof bindExpectActivityCreated>

  let organizationId: string
  let projectId: string
  let datasetId: string
  let authSubject = `oidc|${randomUUID()}`

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [EvalModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    await ensureRbacCatalog(setup.module)
    repositories = setup.getAllRepositories()
    expectActivityCreated = bindExpectActivityCreated(repositories.activityRepository)
    app = setup.module.createNestApplication()
    await app.init()
    request = testSchemaRequester(app)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    authSubject = `oidc|${randomUUID()}`
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  /** A dataset of two records, with a run on it. */
  const createContext = async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: "conversation" },
      },
    )
    const dataset = await repositories.evaluationConversationDatasetRepository.save(
      evaluationConversationDatasetFactory
        .transient({ organization, project })
        .build({ name: "Product questions" }),
    )
    await repositories.evaluationConversationDatasetRecordRepository.save(
      [
        { input: "How do I reset my password?", createdAt: new Date("2026-11-01T10:00:00Z") },
        { input: "Can I change my plan?", createdAt: new Date("2026-11-01T10:01:00Z") },
      ].map((fields) =>
        evaluationConversationDatasetRecordFactory
          .transient({ organization, project, evaluationConversationDataset: dataset })
          .build(fields),
      ),
    )
    await repositories.evaluationConversationRunRepository.save(
      evaluationConversationRunFactory
        .transient({
          organization,
          project,
          agent,
          agentSettings,
          evaluationConversationDataset: dataset,
        })
        .build(),
    )
    organizationId = organization.id
    projectId = project.id
    datasetId = dataset.id
  }

  const subject = (name: string) =>
    request({
      route: EvalConversationDatasetsRoutes.duplicateOne,
      pathParams: { organizationId, projectId, datasetId },
      body: { payload: { name } },
      token: "token",
    })

  it("copies the dataset and its records, without its runs, and records the activity", async () => {
    await createContext()

    const response = await subject("Product questions (copy)")

    expectSchemaResponse(EvalConversationDatasetsRoutes.duplicateOne, response, 201)
    const copyId: string = response.body.data.id
    expect(response.body.data).toMatchObject({
      name: "Product questions (copy)",
      recordCount: 2,
    })
    expect(copyId).not.toBe(datasetId)
    const copiedRecords = await repositories.evaluationConversationDatasetRecordRepository.find({
      where: { evaluationConversationDatasetId: copyId },
      order: { createdAt: "ASC" },
    })
    expect(copiedRecords.map((record) => record.input)).toEqual([
      "How do I reset my password?",
      "Can I change my plan?",
    ])
    expect(
      await repositories.evaluationConversationRunRepository.countBy({
        evaluationConversationDatasetId: copyId,
      }),
    ).toBe(0)
    expect(
      await repositories.evaluationConversationRunRepository.countBy({
        evaluationConversationDatasetId: datasetId,
      }),
    ).toBe(1)
    await expectActivityCreated("evaluationConversationDataset.duplicate", {
      organizationId,
      projectId,
    })
  })

  it("copies the status and the origin of each record", async () => {
    await createContext()
    const recordRepository = repositories.evaluationConversationDatasetRecordRepository
    await recordRepository.update(
      { input: "How do I reset my password?" },
      { status: "validated", origin: "desk" },
    )
    await recordRepository.update(
      { input: "Can I change my plan?" },
      { status: "needs_changes", origin: null },
    )

    const response = await subject("Product questions (copy)")

    expectSchemaResponse(EvalConversationDatasetsRoutes.duplicateOne, response, 201)
    expect(response.body.data.validatedRecordCount).toBe(1)
    const copiedRecords = await recordRepository.find({
      where: { evaluationConversationDatasetId: response.body.data.id },
      order: { createdAt: "ASC" },
    })
    expect(copiedRecords.map(({ status, origin }) => ({ status, origin }))).toEqual([
      { status: "validated", origin: "desk" },
      { status: "needs_changes", origin: null },
    ])
  })

  it("answers 400 for a name too short and creates nothing", async () => {
    await createContext()

    expectResponse(await subject("ab"), 400)
    expect(await repositories.evaluationConversationDatasetRepository.count()).toBe(1)
  })
})
