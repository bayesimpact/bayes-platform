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
import { createSeriesWithRuns } from "@/domains/evaluations/conversation/run-series/e2e-tests/conversation-run-series.helpers"
import {
  createOrganizationWithAgent,
  OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
} from "@/domains/organizations/organization.factory"
import { projectFactory } from "@/domains/projects/project.factory"
import { setupUserGuardForTesting } from "../../../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../../../test/rbac-test.helpers"
import {
  expectSchemaResponse,
  type SchemaRequester,
  testSchemaRequester,
} from "../../../../../../../test/schema-request"
import { EvalModule } from "../../../../eval.module"

describe("Evaluation conversation run series - getAll", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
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

  const subject = () =>
    request({
      route: EvalConversationRunSeriesRoutes.getAll,
      pathParams: { organizationId, projectId },
      token: "token",
    })

  it("lists the series of the project, the newest first, each with its runs", async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: "conversation" },
      },
    )
    organizationId = organization.id
    projectId = project.id
    const scope = { getRepository: setup.getRepository, organization, agent, agentSettings }
    const older = await createSeriesWithRuns({
      ...scope,
      project,
      runs: [{ status: "completed" }, { status: "completed" }],
    })
    const newer = await createSeriesWithRuns({
      ...scope,
      project,
      runs: [{ status: "running" }, { status: "pending" }, { status: "pending" }],
    })
    await repositories.evaluationConversationRunSeriesRepository.update(older.series.id, {
      createdAt: new Date(Date.now() - 60_000),
    })
    const otherProject = await repositories.projectRepository.save(
      projectFactory.transient({ organization }).build(),
    )
    await createSeriesWithRuns({
      ...scope,
      project: otherProject,
      runs: [{ status: "completed" }, { status: "completed" }],
    })

    const response = await subject()

    expectSchemaResponse(EvalConversationRunSeriesRoutes.getAll, response)
    expect(
      response.body.data.map((series) => ({
        id: series.id,
        status: series.status,
        runs: series.runs.map((run) => run.id),
      })),
    ).toEqual([
      { id: newer.series.id, status: "running", runs: newer.runs.map((run) => run.id) },
      { id: older.series.id, status: "completed", runs: older.runs.map((run) => run.id) },
    ])
  })
})
