import { randomUUID } from "node:crypto"
import { AgentModel } from "@bayes-platform/api-contracts"
import {
  CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH,
  EvalConversationRunsRoutes,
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
import { createRunWithConversationDataset } from "@/domains/evaluations/conversation/runs/e2e-tests/conversation-dataset.helpers"
import { EVALUATION_CONVERSATION_RUN_BATCH_SERVICE } from "@/domains/evaluations/conversation/runs/evaluation-conversation-run-batch.interface"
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

describe("Evaluation conversation runs - updateOne", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let expectActivityCreated: ReturnType<typeof bindExpectActivityCreated>

  let organizationId: string
  let projectId: string
  let evaluationConversationRunId: string
  let authSubject = `oidc|${randomUUID()}`

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [EvalModule],
      applyOverrides: (moduleBuilder) =>
        setupUserGuardForTesting(moduleBuilder, () => authSubject)
          .overrideProvider(EVALUATION_CONVERSATION_RUN_BATCH_SERVICE)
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
    organizationId = organization.id
    projectId = project.id
    evaluationConversationRunId = run.id
    return { run }
  }

  const subject = (description: string | null) =>
    request({
      route: EvalConversationRunsRoutes.updateOne,
      pathParams: { organizationId, projectId, evaluationConversationRunId },
      body: { payload: { description } },
      token: "token",
    })

  const storedDescription = async () =>
    (
      await repositories.evaluationConversationRunRepository.findOneByOrFail({
        id: evaluationConversationRunId,
      })
    ).description

  it("writes the description, trimmed, and records the activity", async () => {
    await createContext()

    const response = await subject("  Checks the new greeting  ")

    expectSchemaResponse(EvalConversationRunsRoutes.updateOne, response, 200)
    expect(response.body.data).toMatchObject({
      id: evaluationConversationRunId,
      description: "Checks the new greeting",
    })
    expect(await storedDescription()).toBe("Checks the new greeting")
    await expectActivityCreated("evaluationConversationRun.update", { organizationId, projectId })
  })

  it("changes the description of a completed run", async () => {
    await createContext()
    await repositories.evaluationConversationRunRepository.update(evaluationConversationRunId, {
      status: "completed",
      description: "Before the change",
    })

    const response = await subject("The new greeting lowers the score")

    expectSchemaResponse(EvalConversationRunsRoutes.updateOne, response, 200)
    expect(response.body.data).toMatchObject({
      status: "completed",
      description: "The new greeting lowers the score",
    })
  })

  it.each([null, "   "])("clears the description with %j", async (description) => {
    await createContext()
    await repositories.evaluationConversationRunRepository.update(evaluationConversationRunId, {
      description: "Before the change",
    })

    const response = await subject(description)

    expectSchemaResponse(EvalConversationRunsRoutes.updateOne, response, 200)
    expect(response.body.data.description).toBeNull()
    expect(await storedDescription()).toBeNull()
  })

  it("answers 400 for a description that is too long", async () => {
    await createContext()

    const response = await subject("a".repeat(CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH + 1))

    expectResponse(response, 400)
    expect(await storedDescription()).toBeNull()
  })
})
