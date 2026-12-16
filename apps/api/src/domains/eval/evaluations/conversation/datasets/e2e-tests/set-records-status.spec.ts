import { randomUUID } from "node:crypto"
import {
  type ConversationDatasetRecordsStatusInputDto,
  EvalConversationDatasetsRoutes,
} from "@bayes-platform/eval-contracts"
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
import { contentHashOf } from "@/domains/evaluations/conversation/datasets/records/evaluation-conversation-dataset-record.content-hash"
import { evaluationConversationDatasetRecordFactory } from "@/domains/evaluations/conversation/datasets/records/evaluation-conversation-dataset-record.factory"
import {
  createOrganizationWithProject,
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

describe("Evaluation conversation datasets - setRecordsStatus", () => {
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

  /** A dataset of three drafts. */
  const createContext = async () => {
    const { organization, project } = await createOrganizationWithProject(repositories, {
      user: { authSubject },
      projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
    })
    const dataset = await repositories.evaluationConversationDatasetRepository.save(
      evaluationConversationDatasetFactory.transient({ organization, project }).build(),
    )
    const records = await repositories.evaluationConversationDatasetRecordRepository.save(
      [1, 2, 3].map((minute) =>
        evaluationConversationDatasetRecordFactory
          .transient({ organization, project, evaluationConversationDataset: dataset })
          .build({ createdAt: new Date(Date.UTC(2026, 10, 1, 10, minute)) }),
      ),
    )
    organizationId = organization.id
    projectId = project.id
    datasetId = dataset.id
    return { organization, project, records }
  }

  /** The record as a page that shows its current texts names it. */
  const seen = (record: { id: string; input: string; expectedOutput: string }) => ({
    id: record.id,
    contentHash: contentHashOf(record),
  })

  const subject = (payload: ConversationDatasetRecordsStatusInputDto) =>
    request({
      route: EvalConversationDatasetsRoutes.setRecordsStatus,
      pathParams: { organizationId, projectId, datasetId },
      body: { payload },
      token: "token",
    })

  const statusesOfDataset = async () =>
    (
      await repositories.evaluationConversationDatasetRecordRepository.find({
        where: { evaluationConversationDatasetId: datasetId },
        order: { createdAt: "ASC" },
      })
    ).map((record) => record.status)

  it("sets the status of the records given, and records the activity", async () => {
    const { records } = await createContext()
    const [first, , third] = records.map(seen)

    // A record given twice is one record.
    const response = await subject({ records: [first!, third!, first!], status: "validated" })

    expectSchemaResponse(EvalConversationDatasetsRoutes.setRecordsStatus, response)
    expect(response.body.data).toStrictEqual({ success: true })
    expect(await statusesOfDataset()).toEqual(["validated", "draft", "validated"])
    await expectActivityCreated("evaluationConversationDataset.setRecordsStatus", {
      organizationId,
      projectId,
    })
  })

  it("changes nothing when one record is not a record of the dataset", async () => {
    const { organization, project, records } = await createContext()
    const otherDataset = await repositories.evaluationConversationDatasetRepository.save(
      evaluationConversationDatasetFactory.transient({ organization, project }).build(),
    )
    const otherRecord = await repositories.evaluationConversationDatasetRecordRepository.save(
      evaluationConversationDatasetRecordFactory
        .transient({ organization, project, evaluationConversationDataset: otherDataset })
        .build(),
    )

    expectResponse(
      await subject({ records: [...records, otherRecord].map(seen), status: "needs_changes" }),
      404,
    )

    expect(await statusesOfDataset()).toEqual(["draft", "draft", "draft"])
    const unchangedRecord =
      await repositories.evaluationConversationDatasetRecordRepository.findOneByOrFail({
        id: otherRecord.id,
      })
    expect(unchangedRecord.status).toBe("draft")
  })

  it("changes nothing when the text of one record changed since the person read it", async () => {
    const { records } = await createContext()
    const [first] = records
    const read = records.map(seen)
    await repositories.evaluationConversationDatasetRecordRepository.update(first!.id, {
      expectedOutput: "Another answer, which nobody reviewed.",
    })

    expectResponse(await subject({ records: read, status: "validated" }), 409)

    expect(await statusesOfDataset()).toEqual(["draft", "draft", "draft"])
  })

  it("takes a record whose texts changed by their surrounding spaces only", async () => {
    const { records } = await createContext()
    const [first] = records
    const read = seen(first!)
    await repositories.evaluationConversationDatasetRecordRepository.update(first!.id, {
      expectedOutput: `${first!.expectedOutput}  `,
    })

    expectResponse(await subject({ records: [read], status: "validated" }), 200)

    expect(await statusesOfDataset()).toEqual(["validated", "draft", "draft"])
  })

  it("answers 400 for an empty list of records and for an unknown status", async () => {
    const { records } = await createContext()

    expectResponse(await subject({ records: [], status: "validated" }), 400)
    // @ts-expect-error: a status the contract does not know.
    expectResponse(await subject({ records: records.map(seen), status: "approved" }), 400)
    expect(await statusesOfDataset()).toEqual(["draft", "draft", "draft"])
  })
})
