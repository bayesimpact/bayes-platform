import { randomUUID } from "node:crypto"
import {
  EVAL_REPEATED_RUNS_FEATURE_FLAG,
  EvalExtractionRunSeriesRoutes,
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
  saveRunRecord,
} from "@/domains/evaluations/extraction/run-series/e2e-tests/extraction-run-series.helpers"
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

describe("Evaluation extraction run series - getStability", () => {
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

  /**
   * A series of three completed runs whose summaries hold 3, 3 and 0 perfect matches over three
   * records. The first record of the dataset gets the same answer in every run, the second
   * "4", "5" and "4", which the second run gets wrong.
   */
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
        { status: "completed", perfectMatches: 3 },
        { status: "completed", perfectMatches: 0 },
      ],
    })
    const [stableRecord, unstableRecord] = datasetRecords
    if (!stableRecord || !unstableRecord) throw new Error("The dataset has no two records")
    const unstableValues = ["4", "5", "4"]
    for (const [index, run] of runs.entries()) {
      const scope = { getRepository: setup.getRepository, organization, project, run }
      await saveRunRecord({ ...scope, datasetRecord: stableRecord, agentValue: "2" })
      await saveRunRecord({
        ...scope,
        datasetRecord: unstableRecord,
        agentValue: unstableValues[index] ?? "",
        status: index === 1 ? "mismatch" : "match",
      })
    }
    organizationId = organization.id
    projectId = project.id
    evaluationExtractionRunSeriesId = series.id
    return { project, runs, stableRecord, unstableRecord }
  }

  const subject = (query: Record<string, string> = { page: "0", limit: "50" }) =>
    request({
      route: EvalExtractionRunSeriesRoutes.getStability,
      pathParams: { organizationId, projectId, evaluationExtractionRunSeriesId },
      query,
      token: "token",
    })

  it("gives the figures over the completed runs and the least stable record first", async () => {
    const { runs, stableRecord, unstableRecord } = await createContext()

    const response = await subject()

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.getStability, response)
    const { rows, figures, ...counts } = response.body.data
    expect(counts).toStrictEqual({
      completedRuns: 3,
      totalRuns: 3,
      stableRecords: 1,
      totalRecords: 2,
      total: 2,
      page: 0,
      limit: 50,
    })
    // The figures are over the perfect-match rate of each run: 1, 1 and 0.
    expect(figures.average).toBeCloseTo(2 / 3)
    expect(figures).toMatchObject({ median: 1, min: 0, max: 1 })
    expect(rows.map((row) => row.evaluationExtractionDatasetRecordId)).toEqual([
      unstableRecord.id,
      stableRecord.id,
    ])
    expect(rows[0]).toStrictEqual({
      key: unstableRecord.id,
      evaluationExtractionDatasetRecordId: unstableRecord.id,
      datasetRecordData: unstableRecord.data,
      results: runs.map((run, index) => ({
        runId: run.id,
        position: index + 1,
        status: index === 1 ? "mismatch" : "match",
      })),
      perfectMatches: 2,
      varyingFields: ["answer"],
      errors: 0,
      isStable: false,
    })
    expect(rows[1]).toMatchObject({
      perfectMatches: 3,
      varyingFields: [],
      errors: 0,
      isStable: true,
    })
  })

  it("gives the requested page of the rows, with the figures over all of them", async () => {
    const { stableRecord } = await createContext()

    const response = await subject({ page: "1", limit: "1" })

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.getStability, response)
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

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.getStability, await subject())
    expectSchemaResponse(
      EvalExtractionRunSeriesRoutes.getOne,
      await request({
        route: EvalExtractionRunSeriesRoutes.getOne,
        pathParams: { organizationId, projectId, evaluationExtractionRunSeriesId },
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
