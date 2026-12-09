import { randomUUID } from "node:crypto"
import {
  CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH,
  EvalConversationRunSeriesRoutes,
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
import { createSeriesWithRuns } from "@/domains/evaluations/conversation/run-series/e2e-tests/conversation-run-series.helpers"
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

describe("Evaluation conversation run series - updateOne", () => {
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

  const createContext = async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: "conversation" },
      },
    )
    const { series } = await createSeriesWithRuns({
      getRepository: setup.getRepository,
      organization,
      project,
      agent,
      agentSettings,
      runs: [{ status: "completed" }, { status: "running" }],
    })
    organizationId = organization.id
    projectId = project.id
    evaluationConversationRunSeriesId = series.id
    return { series }
  }

  const subject = (description: string | null) =>
    request({
      route: EvalConversationRunSeriesRoutes.updateOne,
      pathParams: { organizationId, projectId, evaluationConversationRunSeriesId },
      body: { payload: { description } },
      token: "token",
    })

  it("stores the description, trimmed, and returns the series", async () => {
    const { series } = await createContext()

    const response = await subject("  Checks the new greeting  ")

    expectSchemaResponse(EvalConversationRunSeriesRoutes.updateOne, response)
    expect(response.body.data).toMatchObject({
      id: series.id,
      description: "Checks the new greeting",
      status: "running",
    })
    const stored = await repositories.evaluationConversationRunSeriesRepository.findOneByOrFail({
      id: series.id,
    })
    expect(stored.description).toBe("Checks the new greeting")
    await expectActivityCreated("evaluationConversationRunSeries.update", {
      organizationId,
      projectId,
    })
  })

  it("clears the description when it is blank", async () => {
    await createContext()
    expectSchemaResponse(EvalConversationRunSeriesRoutes.updateOne, await subject("A first note"))

    const response = await subject("   ")

    expectSchemaResponse(EvalConversationRunSeriesRoutes.updateOne, response)
    expect(response.body.data.description).toBeNull()
  })

  it("answers 400 for a description that is too long", async () => {
    await createContext()

    expectResponse(await subject("a".repeat(CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH + 1)), 400)
  })
})
