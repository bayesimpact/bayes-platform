import { randomUUID } from "node:crypto"
import { EvalConversationRunSeriesRoutes } from "@bayes-platform/eval-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import { bindExpectActivityCreated } from "@/common/test/activity-test.helpers"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { createSeriesWithRuns } from "@/domains/evaluations/conversation/run-series/e2e-tests/conversation-run-series.helpers"
import { EVALUATION_CONVERSATION_RUN_BATCH_SERVICE } from "@/domains/evaluations/conversation/runs/evaluation-conversation-run-batch.interface"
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

describe("Evaluation conversation run series - cancelOne", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let expectActivityCreated: ReturnType<typeof bindExpectActivityCreated>

  let organizationId: string
  let projectId: string
  let evaluationConversationRunSeriesId: string
  let authSubject = `oidc|${randomUUID()}`

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [EvalModule],
      applyOverrides: (moduleBuilder) =>
        setupUserGuardForTesting(moduleBuilder, () => authSubject)
          .overrideProvider(EVALUATION_CONVERSATION_RUN_BATCH_SERVICE)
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

  it("cancels the runs that have not ended and keeps the completed one", async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: "conversation" },
      },
    )
    const { series, runs } = await createSeriesWithRuns({
      getRepository: setup.getRepository,
      organization,
      project,
      agent,
      agentSettings,
      runs: [
        { status: "completed", averageScore: 4 },
        { status: "running" },
        { status: "pending" },
      ],
    })
    organizationId = organization.id
    projectId = project.id
    evaluationConversationRunSeriesId = series.id

    const response = await request({
      route: EvalConversationRunSeriesRoutes.cancelOne,
      pathParams: { organizationId, projectId, evaluationConversationRunSeriesId },
      token: "token",
    })

    expectSchemaResponse(EvalConversationRunSeriesRoutes.cancelOne, response, 201)
    expect(response.body.data.status).toBe("cancelled")
    expect(response.body.data.runs.map((run) => run.status)).toEqual([
      "completed",
      "cancelled",
      "cancelled",
    ])
    const storedRuns = await repositories.evaluationConversationRunRepository.find({
      order: { seriesPosition: "ASC" },
    })
    expect(storedRuns.map((run) => [run.id, run.status])).toEqual([
      [runs[0]?.id, "completed"],
      [runs[1]?.id, "cancelled"],
      [runs[2]?.id, "cancelled"],
    ])
    await expectActivityCreated("evaluationConversationRunSeries.cancel", {
      organizationId,
      projectId,
    })
  })
})
