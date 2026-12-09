import { randomUUID } from "node:crypto"
import { EvalExtractionRunSeriesRoutes } from "@bayes-platform/eval-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import {
  createSeriesWithRuns,
  saveRunRecord,
} from "@/domains/evaluations/extraction/run-series/e2e-tests/extraction-run-series.helpers"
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

describe("Evaluation extraction run series - getRecord", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
  let evaluationExtractionRunSeriesId: string
  let authSubject = `oidc|${randomUUID()}`

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [EvalModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    await ensureRbacCatalog(setup.module)
    repositories = setup.getAllRepositories()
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

  /** A series of two completed runs and a running one, which has no record yet. */
  const createContext = async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: "extraction" },
      },
    )
    const { series, runs, datasetRecords } = await createSeriesWithRuns({
      getRepository: setup.getRepository,
      organization,
      project,
      agent,
      agentSettings,
      runs: [
        { status: "completed", perfectMatches: 3 },
        { status: "completed", perfectMatches: 2 },
        { status: "running" },
      ],
    })
    const [datasetRecord] = datasetRecords
    if (!datasetRecord) throw new Error("The dataset has no record")
    const [firstRun, secondRun] = runs
    if (!firstRun || !secondRun) throw new Error("The series has no two runs")
    const scope = { getRepository: setup.getRepository, organization, project }
    // Saved out of position order: the route gives them in position order.
    const secondRecord = await saveRunRecord({
      ...scope,
      run: secondRun,
      datasetRecord,
      agentValue: "3",
      status: "mismatch",
    })
    const firstRecord = await saveRunRecord({
      ...scope,
      run: firstRun,
      datasetRecord,
      agentValue: "2",
    })
    organizationId = organization.id
    projectId = project.id
    evaluationExtractionRunSeriesId = series.id
    return { runs, datasetRecord, firstRecord, secondRecord }
  }

  const subject = (query: Record<string, string>) =>
    request({
      route: EvalExtractionRunSeriesRoutes.getRecord,
      pathParams: { organizationId, projectId, evaluationExtractionRunSeriesId },
      query,
      token: "token",
    })

  it("gives what each run gave for the record, in position order", async () => {
    const { runs, datasetRecord, firstRecord, secondRecord } = await createContext()

    const response = await subject({ key: datasetRecord.id })

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.getRecord, response)
    expect(response.body.data.key).toBe(datasetRecord.id)
    expect(
      response.body.data.runs.map((entry) => ({
        runId: entry.runId,
        position: entry.position,
        status: entry.status,
        recordId: entry.record?.id ?? null,
        agentValue: entry.record?.comparison?.answer?.agentValue ?? null,
      })),
    ).toEqual([
      {
        runId: runs[0]?.id,
        position: 1,
        status: "completed",
        recordId: firstRecord.id,
        agentValue: "2",
      },
      {
        runId: runs[1]?.id,
        position: 2,
        status: "completed",
        recordId: secondRecord.id,
        agentValue: "3",
      },
      { runId: runs[2]?.id, position: 3, status: "running", recordId: null, agentValue: null },
    ])
    expect(response.body.data.runs[0]?.record).toMatchObject({
      evaluationExtractionDatasetRecordId: datasetRecord.id,
      status: "match",
      comparison: { answer: { agentValue: "2", groundTruth: "2", status: "match" } },
      datasetRecordData: datasetRecord.data,
      traceUrl: null,
    })
  })

  it("gives no record for a key no run holds", async () => {
    await createContext()

    const response = await subject({ key: randomUUID() })

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.getRecord, response)
    expect(response.body.data.runs.map((entry) => entry.record)).toEqual([null, null, null])
  })

  it("answers 400 without a key", async () => {
    await createContext()

    expectResponse(await subject({}), 400)
  })
})
