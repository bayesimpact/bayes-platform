import { randomUUID } from "node:crypto"
import { AgentModel } from "@bayes-platform/api-contracts"
import {
  EVAL_REPEATED_RUNS_FEATURE_FLAG,
  EvalExtractionRunSeriesRoutes,
} from "@bayes-platform/eval-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import { AUTH_ERRORS } from "@/common/errors/auth-errors"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import {
  createSeriesWithRuns,
  SERIES_KEY_MAPPING,
} from "@/domains/evaluations/extraction/run-series/e2e-tests/extraction-run-series.helpers"
import { EVALUATION_EXTRACTION_RUN_BATCH_SERVICE } from "@/domains/evaluations/extraction/runs/evaluation-extraction-run-batch.interface"
import { addUserToOrganization } from "@/domains/organizations/memberships/organization-membership.factory"
import {
  addFeature,
  createOrganizationWithAgent,
} from "@/domains/organizations/organization.factory"
import type { ProjectRoleKey } from "@/domains/projects/memberships/project-membership.types"
import { projectFactory } from "@/domains/projects/project.factory"
import {
  mockForeignAuthSubject,
  mockOidcEmailForSub,
  setupUserGuardForTesting,
} from "../../../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../../../test/rbac-test.helpers"
import { expectResponse } from "../../../../../../../test/request"
import { type SchemaRequester, testSchemaRequester } from "../../../../../../../test/schema-request"
import { EvalModule } from "../../../../eval.module"

type RouteName = keyof typeof EvalExtractionRunSeriesRoutes

/** The status of an allowed call. */
const ROUTE_STATUSES: Record<RouteName, number> = {
  getAll: 200,
  getOne: 200,
  createOne: 201,
  getStability: 200,
  getRecord: 200,
  cancelOne: 201,
  deleteOne: 200,
  updateOne: 200,
}

const ROUTE_NAMES = Object.keys(ROUTE_STATUSES) as RouteName[]

/** The routes that load the series of their path. */
const SERIES_ROUTE_NAMES: RouteName[] = [
  "getOne",
  "getStability",
  "getRecord",
  "cancelOne",
  "deleteOne",
  "updateOne",
]

describe("Evaluation extraction run series - Auth", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string = randomUUID()
  let projectId: string = randomUUID()
  let evaluationExtractionRunSeriesId: string = randomUUID()
  let datasetId: string = randomUUID()
  let datasetRecordId: string = randomUUID()
  let agentId: string = randomUUID()
  let accessToken: string | undefined = "token"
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
    app = setup.module.createNestApplication()
    await app.init()
    request = testSchemaRequester(app)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    organizationId = randomUUID()
    projectId = randomUUID()
    evaluationExtractionRunSeriesId = randomUUID()
    datasetId = randomUUID()
    datasetRecordId = randomUUID()
    agentId = randomUUID()
    accessToken = "token"
    authSubject = `oidc|${randomUUID()}`
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  /**
   * A extraction agent on a project with the flag, a series of two running runs over a dataset
   * of three records, and a caller with the given roles.
   */
  const createContextForRoles = async (...roleKeys: ProjectRoleKey[]) => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject, email: mockOidcEmailForSub(authSubject) },
        projectMembership: { roleKeys },
        agent: { type: "extraction" },
        agentSettings: {
          model: AgentModel._Mock,
          outputJsonSchema: { type: "object", properties: { answer: { type: "string" } } },
        },
      },
    )
    await addFeature({
      featureFlagRepository: repositories.featureFlagRepository,
      projectId: project.id,
      featureFlagKey: EVAL_REPEATED_RUNS_FEATURE_FLAG,
    })
    const { dataset, datasetRecords, series } = await createSeriesWithRuns({
      getRepository: setup.getRepository,
      organization,
      project,
      agent,
      agentSettings,
      runs: [{ status: "running" }, { status: "running" }],
    })
    organizationId = organization.id
    projectId = project.id
    evaluationExtractionRunSeriesId = series.id
    datasetId = dataset.id
    datasetRecordId = datasetRecords[0]?.id ?? randomUUID()
    agentId = agent.id
    return { organization, project, agent, agentSettings }
  }

  /** Switches the caller to an organization admin who holds no role on the project. */
  const switchToOrganizationAdminWithoutProjectRole = async ({
    organization,
  }: Awaited<ReturnType<typeof createContextForRoles>>) => {
    const organizationAdminAuthSubject = `oidc|${randomUUID()}`
    await addUserToOrganization({
      repositories,
      organization,
      user: {
        authSubject: organizationAdminAuthSubject,
        email: mockOidcEmailForSub(organizationAdminAuthSubject),
      },
      membership: { roleKeys: ["org_admin"] },
    })
    authSubject = organizationAdminAuthSubject
  }

  const seriesParams = () => ({ organizationId, projectId, evaluationExtractionRunSeriesId })

  const subjects: Record<RouteName, () => ReturnType<SchemaRequester>> = {
    getAll: () =>
      request({
        route: EvalExtractionRunSeriesRoutes.getAll,
        pathParams: { organizationId, projectId },
        token: accessToken,
      }),
    getOne: () =>
      request({
        route: EvalExtractionRunSeriesRoutes.getOne,
        pathParams: seriesParams(),
        token: accessToken,
      }),
    createOne: () =>
      request({
        route: EvalExtractionRunSeriesRoutes.createOne,
        pathParams: { organizationId, projectId },
        body: {
          payload: {
            evaluationExtractionDatasetId: datasetId,
            agentId,
            agentSettingsRevision: null,
            keyMapping: SERIES_KEY_MAPPING,
            repetitions: 2,
            recordLimit: null,
          },
        },
        token: accessToken,
      }),
    getStability: () =>
      request({
        route: EvalExtractionRunSeriesRoutes.getStability,
        pathParams: seriesParams(),
        query: { page: "0", limit: "50" },
        token: accessToken,
      }),
    getRecord: () =>
      request({
        route: EvalExtractionRunSeriesRoutes.getRecord,
        pathParams: seriesParams(),
        query: { key: datasetRecordId },
        token: accessToken,
      }),
    cancelOne: () =>
      request({
        route: EvalExtractionRunSeriesRoutes.cancelOne,
        pathParams: seriesParams(),
        token: accessToken,
      }),
    deleteOne: () =>
      request({
        route: EvalExtractionRunSeriesRoutes.deleteOne,
        pathParams: seriesParams(),
        token: accessToken,
      }),
    updateOne: () =>
      request({
        route: EvalExtractionRunSeriesRoutes.updateOne,
        pathParams: seriesParams(),
        body: { payload: { description: "Checks the new greeting" } },
        token: accessToken,
      }),
  }

  // `evaluation.extraction.run.*` on the project: only an evaluator of the project holds them.
  describe.each(ROUTE_NAMES)("EvalExtractionRunSeriesRoutes.%s", (routeName) => {
    const subject = () => subjects[routeName]()

    it("requires an authentication token", async () => {
      accessToken = undefined
      expectResponse(await subject(), 401, AUTH_ERRORS.NO_ACCESS_TOKEN)
    })

    it("answers 400 for a project id that is not a UUID", async () => {
      await createContextForRoles("project_owner", "project_evaluator")
      projectId = "not-a-uuid"
      expectResponse(await subject(), 400)
    })

    it("requires an existing project of the organization", async () => {
      await createContextForRoles("project_owner", "project_evaluator")
      projectId = randomUUID()
      expectResponse(await subject(), 404)
    })

    it("requires the user to be a member of the organization", async () => {
      await createContextForRoles("project_owner", "project_evaluator")
      authSubject = mockForeignAuthSubject()
      expectResponse(await subject(), 401, AUTH_ERRORS.NOT_MEMBER_OF_ORG)
    })

    it("doesn't let a project member in", async () => {
      await createContextForRoles("project_member")
      expectResponse(await subject(), 403, AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
    })

    it("doesn't let a project admin who is not an evaluator in", async () => {
      await createContextForRoles("project_admin")
      expectResponse(await subject(), 403, AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
    })

    it("doesn't let an organization admin outside the project in", async () => {
      const context = await createContextForRoles("project_owner", "project_evaluator")
      await switchToOrganizationAdminWithoutProjectRole(context)
      expectResponse(await subject(), 403, AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
    })

    it("lets a project member who is an evaluator in", async () => {
      await createContextForRoles("project_member", "project_evaluator")
      expectResponse(await subject(), ROUTE_STATUSES[routeName])
    })
  })

  describe.each(SERIES_ROUTE_NAMES)("EvalExtractionRunSeriesRoutes.%s, its series", (routeName) => {
    const subject = () => subjects[routeName]()

    it("answers 400 for a series id that is not a UUID", async () => {
      await createContextForRoles("project_owner", "project_evaluator")
      evaluationExtractionRunSeriesId = "not-a-uuid"
      expectResponse(await subject(), 400)
    })

    it("answers 404 for an unknown series", async () => {
      await createContextForRoles("project_owner", "project_evaluator")
      evaluationExtractionRunSeriesId = randomUUID()
      expectResponse(await subject(), 404)
    })

    it("answers 404 for a series of another project", async () => {
      const { organization, agent, agentSettings } = await createContextForRoles(
        "project_owner",
        "project_evaluator",
      )
      const otherProject = await repositories.projectRepository.save(
        projectFactory.transient({ organization }).build(),
      )
      const { series } = await createSeriesWithRuns({
        getRepository: setup.getRepository,
        organization,
        project: otherProject,
        agent,
        agentSettings,
        runs: [{ status: "completed" }, { status: "completed" }],
      })
      evaluationExtractionRunSeriesId = series.id
      expectResponse(await subject(), 404)
    })
  })
})
