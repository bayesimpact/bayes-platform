import { randomUUID } from "node:crypto"
import { AgentModel } from "@bayes-platform/api-contracts"
import { EvalJudgeInstructionsRoutes } from "@bayes-platform/eval-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { createRunWithConversationDataset } from "@/domains/evaluations/conversation/runs/e2e-tests/conversation-dataset.helpers"
import {
  createOrganizationWithAgent,
  OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
} from "@/domains/organizations/organization.factory"
import { projectFactory } from "@/domains/projects/project.factory"
import { setupUserGuardForTesting } from "../../../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../../../test/rbac-test.helpers"
import { expectResponse } from "../../../../../../../test/request"
import {
  expectSchemaResponse,
  type SchemaRequester,
  testSchemaRequester,
} from "../../../../../../../test/schema-request"
import { EvalModule } from "../../../../eval.module"

describe("Evaluation judge instructions - createOne", () => {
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

  /** A run of the project that gave its judge the given instructions. */
  const createContext = async (judgeInstructions: string | null = "Only grade the facts.") => {
    const { organization, project, agent, agentSettings, user } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject, name: "Alex Example" },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: "conversation" },
        agentSettings: { model: AgentModel._Mock },
      },
    )
    organizationId = organization.id
    projectId = project.id
    const createRun = async (inProject = project) => {
      const { run } = await createRunWithConversationDataset({
        getRepository: setup.getRepository,
        organization,
        project: inProject,
        agent,
        agentSettings,
      })
      await repositories.evaluationConversationRunRepository.update(run.id, { judgeInstructions })
      return run
    }
    return { organization, user, run: await createRun(), createRun }
  }

  const subject = (evaluationConversationRunId: string) =>
    request({
      route: EvalJudgeInstructionsRoutes.createOne,
      pathParams: { organizationId, projectId },
      body: { payload: { evaluationConversationRunId } },
      token: "token",
    })

  it("saves the run's instructions by the caller, and points the run at them", async () => {
    const { run, user } = await createContext()

    const response = await subject(run.id)

    expectSchemaResponse(EvalJudgeInstructionsRoutes.createOne, response, 201)
    expect(response.body.data).toMatchObject({
      content: "Only grade the facts.",
      createdBy: { id: user.id, name: "Alex Example" },
    })
    const saved = await repositories.evaluationJudgeInstructionRepository.findOneByOrFail({
      id: response.body.data.id,
    })
    expect(saved).toMatchObject({ organizationId, projectId, createdByUserId: user.id })
    expect(
      await repositories.evaluationConversationRunRepository.findOneByOrFail({ id: run.id }),
    ).toMatchObject({ judgeInstructionId: saved.id })
  })

  it("answers 422 for a run whose instructions are saved already", async () => {
    const { run } = await createContext()
    expectResponse(await subject(run.id), 201)

    expectResponse(await subject(run.id), 422)
    expect(await repositories.evaluationJudgeInstructionRepository.count()).toBe(1)
  })

  it("answers 422 for a run that gave its judge no instructions", async () => {
    const { run } = await createContext(null)

    expectResponse(await subject(run.id), 422)
    expect(await repositories.evaluationJudgeInstructionRepository.count()).toBe(0)
  })

  it("answers 404 for a run that does not exist", async () => {
    await createContext()

    expectResponse(await subject(randomUUID()), 404)
  })

  it("answers 404 for a run of another project", async () => {
    const { organization, createRun } = await createContext()
    const otherProject = await repositories.projectRepository.save(
      projectFactory.transient({ organization }).build(),
    )
    const otherRun = await createRun(otherProject)

    expectResponse(await subject(otherRun.id), 404)
    expect(await repositories.evaluationJudgeInstructionRepository.count()).toBe(0)
  })

  it("answers 400 for a run id that is not a UUID", async () => {
    await createContext()

    expectResponse(await subject("not-a-uuid"), 400)
  })
})
