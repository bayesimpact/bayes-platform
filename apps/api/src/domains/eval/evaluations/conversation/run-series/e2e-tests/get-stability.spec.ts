import { randomUUID } from "node:crypto"
import {
  EVAL_REPEATED_RUNS_FEATURE_FLAG,
  EvalConversationRunSeriesRoutes,
} from "@bayes-platform/eval-contracts"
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
  saveGradedRunRecord,
} from "@/domains/evaluations/conversation/run-series/e2e-tests/conversation-run-series.helpers"
import {
  addFeature,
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

describe("Evaluation conversation run series - getStability", () => {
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

  /**
   * A series of three completed runs with the average scores 4, 3.5 and 4.5. The first record of
   * the dataset gets 4 in every run, the second 5, 2 and 4.
   */
  const createContext = async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: "conversation" },
      },
    )
    const { series, runs, datasetRecords } = await createSeriesWithRuns({
      getRepository: setup.getRepository,
      organization,
      project,
      agent,
      agentSettings,
      runs: [
        { status: "completed", averageScore: 4 },
        { status: "completed", averageScore: 3.5 },
        { status: "completed", averageScore: 4.5 },
      ],
    })
    const [stableRecord, unstableRecord] = datasetRecords
    if (!stableRecord || !unstableRecord) throw new Error("The dataset has no two records")
    const unstableScores = [5, 2, 4]
    for (const [index, run] of runs.entries()) {
      const scope = { getRepository: setup.getRepository, organization, project, run }
      await saveGradedRunRecord({ ...scope, datasetRecord: stableRecord, score: 4 })
      await saveGradedRunRecord({
        ...scope,
        datasetRecord: unstableRecord,
        score: unstableScores[index] ?? 0,
      })
    }
    organizationId = organization.id
    projectId = project.id
    evaluationConversationRunSeriesId = series.id
    return { project, runs, stableRecord, unstableRecord }
  }

  const subject = (query: Record<string, string> = { page: "0", limit: "50" }) =>
    request({
      route: EvalConversationRunSeriesRoutes.getStability,
      pathParams: { organizationId, projectId, evaluationConversationRunSeriesId },
      query,
      token: "token",
    })

  it("gives the figures over the completed runs and the least stable record first", async () => {
    const { runs, stableRecord, unstableRecord } = await createContext()

    const response = await subject()

    expectSchemaResponse(EvalConversationRunSeriesRoutes.getStability, response)
    const { rows, ...figures } = response.body.data
    expect(figures).toStrictEqual({
      completedRuns: 3,
      totalRuns: 3,
      figures: { average: 4, median: 4, min: 3.5, max: 4.5 },
      stableRecords: 1,
      totalRecords: 2,
      total: 2,
      page: 0,
      limit: 50,
    })
    expect(rows.map((row) => row.evaluationConversationDatasetRecordId)).toEqual([
      unstableRecord.id,
      stableRecord.id,
    ])
    expect(rows[0]).toStrictEqual({
      key: unstableRecord.id,
      evaluationConversationDatasetRecordId: unstableRecord.id,
      input: unstableRecord.input,
      expectedOutput: unstableRecord.expectedOutput,
      scores: runs.map((run, index) => ({
        runId: run.id,
        position: index + 1,
        status: "graded",
        score: [5, 2, 4][index],
      })),
      median: 4,
      spread: 3,
      errors: 0,
      isStable: false,
    })
    expect(rows[1]).toMatchObject({ spread: 0, isStable: true })
  })

  it("gives the requested page of the rows, with the figures over all of them", async () => {
    const { stableRecord } = await createContext()

    const response = await subject({ page: "1", limit: "1" })

    expectSchemaResponse(EvalConversationRunSeriesRoutes.getStability, response)
    expect(response.body.data).toMatchObject({ stableRecords: 1, total: 2, page: 1, limit: 1 })
    expect(response.body.data.rows.map((row) => row.key)).toEqual([stableRecord.id])
  })

  it("still answers once the flag was turned off on the project", async () => {
    const { project } = await createContext()
    await addFeature({
      featureFlagRepository: repositories.featureFlagRepository,
      projectId: project.id,
      featureFlagKey: EVAL_REPEATED_RUNS_FEATURE_FLAG,
    })
    await repositories.featureFlagRepository.update(
      { projectId: project.id, featureFlagKey: EVAL_REPEATED_RUNS_FEATURE_FLAG },
      { enabled: false },
    )

    expectSchemaResponse(EvalConversationRunSeriesRoutes.getStability, await subject())
    expectSchemaResponse(
      EvalConversationRunSeriesRoutes.getOne,
      await request({
        route: EvalConversationRunSeriesRoutes.getOne,
        pathParams: { organizationId, projectId, evaluationConversationRunSeriesId },
        token: "token",
      }),
    )
  })

  it.each<Record<string, string>>([
    { page: "0", limit: "101" },
    { page: "-1", limit: "50" },
    { page: "0" },
  ])("answers 400 for the page %p", async (query) => {
    await createContext()

    expectResponse(await subject(query), 400)
  })
})
