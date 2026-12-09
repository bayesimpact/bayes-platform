import { randomUUID } from "node:crypto"
import { EvalConversationRunSeriesRoutes } from "@bayes-platform/eval-contracts"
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
  type SeededSeriesRun,
} from "@/domains/evaluations/conversation/run-series/e2e-tests/conversation-run-series.helpers"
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

describe("Evaluation conversation run series - getOne", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
  let evaluationConversationRunSeriesId: string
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

  /** A series with the given runs, on a project that lacks the flag: reads do not need it. */
  const createContext = async (runs: SeededSeriesRun[]) => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: "conversation" },
      },
    )
    const seeded = await createSeriesWithRuns({
      getRepository: setup.getRepository,
      organization,
      project,
      agent,
      agentSettings,
      runs,
    })
    organizationId = organization.id
    projectId = project.id
    evaluationConversationRunSeriesId = seeded.series.id
    return { ...seeded, agent, agentSettings }
  }

  const subject = () =>
    request({
      route: EvalConversationRunSeriesRoutes.getOne,
      pathParams: { organizationId, projectId, evaluationConversationRunSeriesId },
      token: "token",
    })

  it("returns the series with its runs in position order", async () => {
    const { series, runs, dataset, agent, agentSettings } = await createContext([
      { status: "completed", averageScore: 4 },
      { status: "completed", averageScore: 3 },
      { status: "completed", averageScore: 5 },
    ])

    const response = await subject()

    expectSchemaResponse(EvalConversationRunSeriesRoutes.getOne, response)
    expect(response.body.data).toStrictEqual({
      id: series.id,
      evaluationConversationDatasetId: dataset.id,
      subsetId: null,
      agentId: agent.id,
      agentSettings: {
        instructions: agentSettings.instructions,
        model: agentSettings.model,
        revision: agentSettings.revision,
        providerOptions: agentSettings.providerOptions,
        documentsRagMode: agentSettings.documentsRagMode,
      },
      repetitions: 3,
      recordLimit: null,
      judgeModel: series.judgeModel,
      judgeInstructions: null,
      judgeInstructionId: null,
      description: null,
      status: "completed",
      runs: runs.map((run, index) => ({
        id: run.id,
        position: index + 1,
        status: "completed",
        summary: run.summary,
      })),
      createdAt: series.createdAt.getTime(),
      updatedAt: series.updatedAt.getTime(),
    })
  })

  it.each([
    { statuses: ["completed", "running", "pending"], expected: "running" },
    { statuses: ["completed", "failed", "cancelled"], expected: "failed" },
    { statuses: ["completed", "cancelled", "completed"], expected: "cancelled" },
  ] as const)("derives the status $expected from the runs $statuses", async ({
    statuses,
    expected,
  }) => {
    await createContext(statuses.map((status) => ({ status })))

    const response = await subject()

    expectSchemaResponse(EvalConversationRunSeriesRoutes.getOne, response)
    expect(response.body.data.status).toBe(expected)
  })
})
