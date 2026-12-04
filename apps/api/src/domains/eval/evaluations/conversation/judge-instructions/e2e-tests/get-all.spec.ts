import { randomUUID } from "node:crypto"
import { EvalJudgeInstructionsRoutes } from "@bayes-platform/eval-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { evaluationJudgeInstructionFactory } from "@/domains/evaluations/conversation/judge-instructions/evaluation-judge-instruction.factory"
import {
  createOrganizationWithProject,
  OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
} from "@/domains/organizations/organization.factory"
import { projectFactory } from "@/domains/projects/project.factory"
import { userFactory } from "@/domains/users/user.factory"
import { setupUserGuardForTesting } from "../../../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../../../test/rbac-test.helpers"
import {
  expectSchemaResponse,
  type SchemaRequester,
  testSchemaRequester,
} from "../../../../../../../test/schema-request"
import { EvalModule } from "../../../../eval.module"

describe("Evaluation judge instructions - getAll", () => {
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
      route: EvalJudgeInstructionsRoutes.getAll,
      pathParams: { organizationId, projectId },
      token: "token",
    })

  it("lists the project's saved instructions, newest first, with who saved them", async () => {
    const { organization, project } = await createOrganizationWithProject(repositories, {
      user: { authSubject },
      projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
    })
    organizationId = organization.id
    projectId = project.id
    const named = await repositories.userRepository.save(userFactory.build({ name: "Sam Rivera" }))
    const unnamed = await repositories.userRepository.save(
      userFactory.build({ name: null, email: "lee@example.org" }),
    )
    const otherProject = await repositories.projectRepository.save(
      projectFactory.transient({ organization }).build(),
    )
    const save = (
      content: string,
      daysAgo: number,
      createdByUser?: typeof named,
      inProject = project,
    ) =>
      repositories.evaluationJudgeInstructionRepository.save(
        evaluationJudgeInstructionFactory
          .transient({ organization, project: inProject, createdByUser })
          .build({ content, createdAt: new Date(Date.now() - daysAgo * 86_400_000) }),
      )
    await save("Oldest, by someone gone", 30)
    const newest = await save("Newest", 1, named)
    await save("Middle", 5, unnamed)
    await save("Of another project", 0, named, otherProject)

    const response = await subject()

    expectSchemaResponse(EvalJudgeInstructionsRoutes.getAll, response, 200)
    expect(response.body.data).toEqual([
      {
        id: newest.id,
        content: "Newest",
        createdBy: { id: named.id, name: "Sam Rivera" },
        createdAt: newest.createdAt.getTime(),
      },
      expect.objectContaining({
        content: "Middle",
        createdBy: { id: unnamed.id, name: "lee@example.org" },
      }),
      expect.objectContaining({ content: "Oldest, by someone gone", createdBy: null }),
    ])
  })
})
