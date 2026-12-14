import { randomUUID } from "node:crypto"
import { AgentModel } from "@bayes-platform/api-contracts"
import { EvalJudgeInstructionsRoutes } from "@bayes-platform/eval-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import { AUTH_ERRORS } from "@/common/errors/auth-errors"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { createRunWithConversationDataset } from "@/domains/evaluations/conversation/runs/e2e-tests/conversation-dataset.helpers"
import { addUserToOrganization } from "@/domains/organizations/memberships/organization-membership.factory"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import type { ProjectRoleKey } from "@/domains/projects/memberships/project-membership.types"
import {
  mockForeignAuthSubject,
  mockOidcEmailForSub,
  setupUserGuardForTesting,
} from "../../../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../../../test/rbac-test.helpers"
import { expectResponse } from "../../../../../../../test/request"
import { type SchemaRequester, testSchemaRequester } from "../../../../../../../test/schema-request"
import { EvalModule } from "../../../../eval.module"

type RouteName = keyof typeof EvalJudgeInstructionsRoutes

/** The status of an allowed call. */
const ROUTE_STATUSES: Record<RouteName, number> = {
  getAll: 200,
  createOne: 201,
}

const ROUTE_NAMES = Object.keys(ROUTE_STATUSES) as RouteName[]

describe("Evaluation judge instructions - Auth", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string = randomUUID()
  let projectId: string = randomUUID()
  let evaluationConversationRunId: string = randomUUID()
  let accessToken: string | undefined = "token"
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
    organizationId = randomUUID()
    projectId = randomUUID()
    evaluationConversationRunId = randomUUID()
    accessToken = "token"
    authSubject = `oidc|${randomUUID()}`
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  /** A run that gave its judge instructions not saved yet, and a caller with the given roles. */
  const createContextForRoles = async (...roleKeys: ProjectRoleKey[]) => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject, email: mockOidcEmailForSub(authSubject) },
        projectMembership: { roleKeys },
        agent: { type: "conversation" },
        agentSettings: { model: AgentModel._Mock },
      },
    )
    const { run } = await createRunWithConversationDataset({
      getRepository: setup.getRepository,
      organization,
      project,
      agent,
      agentSettings,
    })
    await repositories.evaluationConversationRunRepository.update(run.id, {
      judgeInstructions: "Only grade the facts.",
    })
    organizationId = organization.id
    projectId = project.id
    evaluationConversationRunId = run.id
    return { organization }
  }

  const subjects: Record<RouteName, () => ReturnType<SchemaRequester>> = {
    getAll: () =>
      request({
        route: EvalJudgeInstructionsRoutes.getAll,
        pathParams: { organizationId, projectId },
        token: accessToken,
      }),
    createOne: () =>
      request({
        route: EvalJudgeInstructionsRoutes.createOne,
        pathParams: { organizationId, projectId },
        body: { payload: { evaluationConversationRunId } },
        token: accessToken,
      }),
  }

  // `evaluation.judge_instruction.*` on the project: only an evaluator of the project holds them.
  describe.each(ROUTE_NAMES)("EvalJudgeInstructionsRoutes.%s", (routeName) => {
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
      const { organization } = await createContextForRoles("project_owner", "project_evaluator")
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
      expectResponse(await subject(), 403, AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
    })

    it("lets a project member who is an evaluator in", async () => {
      await createContextForRoles("project_member", "project_evaluator")
      expectResponse(await subject(), ROUTE_STATUSES[routeName])
    })
  })
})
