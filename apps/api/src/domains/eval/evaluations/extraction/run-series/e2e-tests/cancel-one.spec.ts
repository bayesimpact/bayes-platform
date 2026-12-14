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
import { createSeriesWithRuns } from "@/domains/evaluations/extraction/run-series/e2e-tests/extraction-run-series.helpers"
import { EVALUATION_EXTRACTION_RUN_BATCH_SERVICE } from "@/domains/evaluations/extraction/runs/evaluation-extraction-run-batch.interface"
import { EvaluationExtractionRunCsvExportService } from "@/domains/evaluations/extraction/runs/evaluation-extraction-run-csv-export.service"
import { EvaluationExtractionRunStatusNotifierService } from "@/domains/evaluations/extraction/runs/evaluation-extraction-run-status-notifier.service"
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

const mockGenerateAndStoreDocument = jest.fn().mockResolvedValue(undefined)

describe("Evaluation extraction run series - cancelOne", () => {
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
          })
          .overrideProvider(EvaluationExtractionRunCsvExportService)
          .useValue({ generateAndStoreDocument: mockGenerateAndStoreDocument }),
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
    mockGenerateAndStoreDocument.mockReset()
    mockGenerateAndStoreDocument.mockResolvedValue(undefined)
    jest.restoreAllMocks()
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  /** A series of a completed run, a running one and a pending one. */
  const createContext = async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: "extraction" },
      },
    )
    const { series, runs } = await createSeriesWithRuns({
      getRepository: setup.getRepository,
      organization,
      project,
      agent,
      agentSettings,
      runs: [
        { status: "completed", perfectMatches: 3 },
        { status: "running" },
        { status: "pending" },
      ],
    })
    organizationId = organization.id
    projectId = project.id
    evaluationExtractionRunSeriesId = series.id
    return { runs }
  }

  const subject = () =>
    request({
      route: EvalExtractionRunSeriesRoutes.cancelOne,
      pathParams: { organizationId, projectId, evaluationExtractionRunSeriesId },
      token: "token",
    })

  it("cancels the runs that have not ended and keeps the completed one", async () => {
    const { runs } = await createContext()

    const response = await subject()

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.cancelOne, response, 201)
    expect(response.body.data.status).toBe("cancelled")
    expect(response.body.data.runs.map((run) => run.status)).toEqual([
      "completed",
      "cancelled",
      "cancelled",
    ])
    const storedRuns = await repositories.evaluationExtractionRunRepository.find({
      order: { seriesPosition: "ASC" },
    })
    expect(storedRuns.map((run) => [run.id, run.status])).toEqual([
      [runs[0]?.id, "completed"],
      [runs[1]?.id, "cancelled"],
      [runs[2]?.id, "cancelled"],
    ])
    await expectActivityCreated("evaluationExtractionRunSeries.cancel", {
      organizationId,
      projectId,
    })
  })

  it("builds the CSV export of each run it cancelled, not of the completed one", async () => {
    const { runs } = await createContext()

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.cancelOne, await subject(), 201)

    expect(mockGenerateAndStoreDocument.mock.calls.map(([run]) => run.id).sort()).toEqual(
      [runs[1]?.id, runs[2]?.id].sort(),
    )
  })

  it("still cancels every run when a CSV export fails", async () => {
    await createContext()
    mockGenerateAndStoreDocument.mockRejectedValueOnce(new Error("The storage is down"))

    const response = await subject()

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.cancelOne, response, 201)
    expect(response.body.data.runs.map((run) => run.status)).toEqual([
      "completed",
      "cancelled",
      "cancelled",
    ])
    expect(mockGenerateAndStoreDocument).toHaveBeenCalledTimes(2)
  })

  it("builds the CSV export of the runs it cancelled when another run fails to cancel", async () => {
    const { runs } = await createContext()
    // The running run is cancelled, then telling its new status fails: the series cancel throws.
    jest
      .spyOn(
        setup.module.get(EvaluationExtractionRunStatusNotifierService, { strict: false }),
        "notifyRunStatusChanged",
      )
      .mockRejectedValueOnce(new Error("The notifier is down"))

    const response = await subject()

    expect(response.status).toBe(500)
    expect(mockGenerateAndStoreDocument.mock.calls.map(([run]) => run.id).sort()).toEqual(
      [runs[1]?.id, runs[2]?.id].sort(),
    )
  })
})
