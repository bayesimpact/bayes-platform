import { randomUUID } from "node:crypto"
import { EvalExtractionRunSeriesRoutes } from "@bayes-platform/eval-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import { bindExpectActivityCreated } from "@/common/test/activity-test.helpers"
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
import { EVALUATION_EXTRACTION_RUN_BATCH_SERVICE } from "@/domains/evaluations/extraction/runs/evaluation-extraction-run-batch.interface"
import {
  createOrganizationWithAgent,
  OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
} from "@/domains/organizations/organization.factory"
import { setupUserGuardForTesting } from "../../../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../../../test/rbac-test.helpers"
import {
  expectSchemaResponse,
  type SchemaRequester,
  testSchemaRequester,
} from "../../../../../../../test/schema-request"
import { EvalModule } from "../../../../eval.module"

describe("Evaluation extraction run series - deleteOne", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let expectActivityCreated: ReturnType<typeof bindExpectActivityCreated>

  let organizationId: string
  let projectId: string
  let evaluationExtractionRunSeriesId: string
  let authSubject = `oidc|${randomUUID()}`

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [EvalModule],
      applyOverrides: (moduleBuilder) =>
        setupUserGuardForTesting(moduleBuilder, () => authSubject)
          .overrideProvider(EVALUATION_EXTRACTION_RUN_BATCH_SERVICE)
          .useValue({
            enqueueExecuteRun: jest.fn().mockResolvedValue(undefined),
            removePendingExecuteRun: jest.fn().mockResolvedValue(undefined),
            enqueueRunRecords: jest.fn().mockResolvedValue(undefined),
            retryRunRecords: jest.fn().mockResolvedValue(undefined),
            removePendingRunRecords: jest.fn().mockResolvedValue(undefined),
          }),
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

  it("deletes the series with its runs and their records", async () => {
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
      ],
    })
    const [datasetRecord] = datasetRecords
    if (!datasetRecord) throw new Error("The dataset has no record")
    for (const run of runs) {
      await saveRunRecord({
        getRepository: setup.getRepository,
        organization,
        project,
        run,
        datasetRecord,
        agentValue: "2",
      })
    }
    organizationId = organization.id
    projectId = project.id
    evaluationExtractionRunSeriesId = series.id

    const response = await request({
      route: EvalExtractionRunSeriesRoutes.deleteOne,
      pathParams: { organizationId, projectId, evaluationExtractionRunSeriesId },
      token: "token",
    })

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.deleteOne, response)
    expect(response.body.data).toStrictEqual({ success: true })
    expect(await repositories.evaluationExtractionRunSeriesRepository.count()).toBe(0)
    expect(await repositories.evaluationExtractionRunRepository.count()).toBe(0)
    expect(await repositories.evaluationExtractionRunRecordRepository.count()).toBe(0)
    await expectActivityCreated("evaluationExtractionRunSeries.delete", {
      organizationId,
      projectId,
    })
  })
})
