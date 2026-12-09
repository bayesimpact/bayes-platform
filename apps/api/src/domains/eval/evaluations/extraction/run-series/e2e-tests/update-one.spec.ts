import { randomUUID } from "node:crypto"
import {
  CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH,
  EvalExtractionRunSeriesRoutes,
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
import { createSeriesWithRuns } from "@/domains/evaluations/extraction/run-series/e2e-tests/extraction-run-series.helpers"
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

describe("Evaluation extraction run series - updateOne", () => {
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
        agent: { type: "extraction" },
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
    evaluationExtractionRunSeriesId = series.id
    return { series }
  }

  const subject = (description: string | null) =>
    request({
      route: EvalExtractionRunSeriesRoutes.updateOne,
      pathParams: { organizationId, projectId, evaluationExtractionRunSeriesId },
      body: { payload: { description } },
      token: "token",
    })

  it("stores the description, trimmed, and returns the series", async () => {
    const { series } = await createContext()

    const response = await subject("  Checks the new greeting  ")

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.updateOne, response)
    expect(response.body.data).toMatchObject({
      id: series.id,
      description: "Checks the new greeting",
      status: "running",
    })
    const stored = await repositories.evaluationExtractionRunSeriesRepository.findOneByOrFail({
      id: series.id,
    })
    expect(stored.description).toBe("Checks the new greeting")
    await expectActivityCreated("evaluationExtractionRunSeries.update", {
      organizationId,
      projectId,
    })
  })

  it("clears the description when it is blank", async () => {
    await createContext()
    expectSchemaResponse(EvalExtractionRunSeriesRoutes.updateOne, await subject("A first note"))

    const response = await subject("   ")

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.updateOne, response)
    expect(response.body.data.description).toBeNull()
  })

  it("answers 400 for a description that is too long", async () => {
    await createContext()

    expectResponse(await subject("a".repeat(CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH + 1)), 400)
  })
})
