import { randomUUID } from "node:crypto"
import { AgentModel } from "@bayes-platform/api-contracts"
import {
  CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH,
  CONVERSATION_RUN_JUDGE_INSTRUCTIONS_MAX_LENGTH,
  type ConversationRunInputDto,
  EvalConversationRunsRoutes,
} from "@bayes-platform/eval-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { agentSettingsFactory } from "@/domains/agents/settings/agent.settings.factory"
import { evaluationConversationDatasetFactory } from "@/domains/evaluations/conversation/datasets/evaluation-conversation-dataset.factory"
import { evaluationConversationDatasetRecordFactory } from "@/domains/evaluations/conversation/datasets/records/evaluation-conversation-dataset-record.factory"
import { evaluationConversationDatasetSubsetFactory } from "@/domains/evaluations/conversation/datasets/subsets/evaluation-conversation-dataset-subset.factory"
import { evaluationJudgeInstructionFactory } from "@/domains/evaluations/conversation/judge-instructions/evaluation-judge-instruction.factory"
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

describe("Evaluation conversation runs - createOne", () => {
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

  const createContext = async (agentType: "conversation" | "extraction" = "conversation") => {
    const { organization, project, agent, agentSettings, user } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: agentType },
        agentSettings: { model: AgentModel._Mock },
      },
    )
    const dataset = await repositories.evaluationConversationDatasetRepository.save(
      evaluationConversationDatasetFactory.transient({ organization, project }).build(),
    )
    organizationId = organization.id
    projectId = project.id
    const validPayload: ConversationRunInputDto = {
      agentId: agent.id,
      agentSettingsRevision: null,
      datasetId: dataset.id,
      judgeModel: AgentModel.Gemini35Flash,
      judgeInstructions: null,
      judgeInstructionId: null,
      description: null,
    }
    return { organization, project, agent, agentSettings, dataset, validPayload, user }
  }

  /** Instructions for the judge that another evaluator of the project saved. */
  const saveInstruction = async (
    { organization, project }: Awaited<ReturnType<typeof createContext>>,
    content = "Only grade the facts.",
  ) =>
    repositories.evaluationJudgeInstructionRepository.save(
      evaluationJudgeInstructionFactory.transient({ organization, project }).build({ content }),
    )

  const subject = (payload: ConversationRunInputDto) =>
    request({
      route: EvalConversationRunsRoutes.createOne,
      pathParams: { organizationId, projectId },
      body: { payload },
      token: "token",
    })

  const expectNoRun = async () =>
    expect(await repositories.evaluationConversationRunRepository.count()).toBe(0)

  it("creates a pending run on the version in production", async () => {
    const { agent, agentSettings, dataset, validPayload } = await createContext()

    const response = await subject(validPayload)

    expectSchemaResponse(EvalConversationRunsRoutes.createOne, response, 201)
    const runs = await repositories.evaluationConversationRunRepository.find()
    expect(runs).toHaveLength(1)
    expect(response.body.data).toStrictEqual({
      id: runs[0]?.id,
      evaluationConversationDatasetId: dataset.id,
      evaluationConversationDatasetSubsetId: null,
      agentId: agent.id,
      agentSettings: {
        instructions: agentSettings.instructions,
        model: agentSettings.model,
        revision: agentSettings.revision,
        providerOptions: agentSettings.providerOptions,
        documentsRagMode: agentSettings.documentsRagMode,
      },
      status: "pending",
      judgeModel: AgentModel.Gemini35Flash,
      judgeInstructions: null,
      judgeInstructionId: null,
      description: null,
      summary: null,
      seriesId: null,
      seriesPosition: null,
      createdAt: runs[0]?.createdAt.getTime(),
      updatedAt: runs[0]?.updatedAt.getTime(),
    })
    expect(runs[0]?.agentSettingsId).toBe(agentSettings.id)
  })

  it("creates a run of a subset of the dataset", async () => {
    const { organization, project, dataset, validPayload } = await createContext()
    const subset = await repositories.evaluationConversationDatasetSubsetRepository.save(
      evaluationConversationDatasetSubsetFactory
        .transient({ organization, project, evaluationConversationDataset: dataset })
        .build(),
    )
    await repositories.evaluationConversationDatasetRecordRepository.save(
      evaluationConversationDatasetRecordFactory
        .transient({ organization, project, evaluationConversationDataset: dataset })
        .build({ evaluationConversationDatasetSubsetId: subset.id }),
    )

    const response = await subject({ ...validPayload, subsetId: subset.id })

    expectSchemaResponse(EvalConversationRunsRoutes.createOne, response, 201)
    expect(response.body.data.evaluationConversationDatasetSubsetId).toBe(subset.id)
    const [run] = await repositories.evaluationConversationRunRepository.find()
    expect(run?.evaluationConversationDatasetSubsetId).toBe(subset.id)
  })

  it("answers 422 for a subset with no record, and creates no run", async () => {
    const { organization, project, dataset, validPayload } = await createContext()
    const subset = await repositories.evaluationConversationDatasetSubsetRepository.save(
      evaluationConversationDatasetSubsetFactory
        .transient({ organization, project, evaluationConversationDataset: dataset })
        .build(),
    )

    expectResponse(await subject({ ...validPayload, subsetId: subset.id }), 422)
    await expectNoRun()
  })

  it("answers 404 for a subset of another dataset, and creates no run", async () => {
    const { organization, project, validPayload } = await createContext()
    const otherDataset = await repositories.evaluationConversationDatasetRepository.save(
      evaluationConversationDatasetFactory.transient({ organization, project }).build(),
    )
    const otherSubset = await repositories.evaluationConversationDatasetSubsetRepository.save(
      evaluationConversationDatasetSubsetFactory
        .transient({ organization, project, evaluationConversationDataset: otherDataset })
        .build(),
    )

    expectResponse(await subject({ ...validPayload, subsetId: otherSubset.id }), 404)
    await expectNoRun()
  })

  it("records evaluationConversationRun.create once", async () => {
    const { validPayload } = await createContext()

    expectSchemaResponse(EvalConversationRunsRoutes.createOne, await subject(validPayload), 201)

    const activities = await repositories.activityRepository.findBy({
      action: "evaluationConversationRun.create",
    })
    expect(activities).toHaveLength(1)
    expect(activities[0]).toMatchObject({ organizationId, projectId })
  })

  it("trims the judge instructions and stores blank ones as null", async () => {
    const { validPayload } = await createContext()

    const response = await subject({
      ...validPayload,
      judgeInstructions: "  Grade strictly on factual accuracy.  ",
    })
    const blankResponse = await subject({ ...validPayload, judgeInstructions: "   " })

    expectSchemaResponse(EvalConversationRunsRoutes.createOne, response, 201)
    expect(response.body.data.judgeInstructions).toBe("Grade strictly on factual accuracy.")
    expectSchemaResponse(EvalConversationRunsRoutes.createOne, blankResponse, 201)
    expect(blankResponse.body.data.judgeInstructions).toBeNull()
    const runs = await repositories.evaluationConversationRunRepository.find({
      order: { createdAt: "ASC" },
    })
    expect(runs.map((run) => run.judgeInstructions)).toEqual([
      "Grade strictly on factual accuracy.",
      null,
    ])
  })

  it("pins the requested saved version", async () => {
    const { organization, project, agent, agentSettings, validPayload } = await createContext()
    await repositories.agentSettingsRepository.save(
      agentSettingsFactory
        .transient({ organization, project, agent })
        .build({ revision: 2, instructions: "Newer helpful assistant instructions" }),
    )

    const response = await subject({ ...validPayload, agentSettingsRevision: 1 })

    expectSchemaResponse(EvalConversationRunsRoutes.createOne, response, 201)
    expect(response.body.data.agentSettings.revision).toBe(1)
    expect(response.body.data.agentSettings.instructions).toBe(agentSettings.instructions)
    const [run] = await repositories.evaluationConversationRunRepository.find()
    expect(run?.agentSettingsId).toBe(agentSettings.id)
  })

  it("pins the version in production when it is not the first one", async () => {
    const { organization, project, agent, agentSettings, validPayload } = await createContext()
    await repositories.agentSettingsRepository.update(agentSettings.id, { isProduction: false })
    const versionInProduction = await repositories.agentSettingsRepository.save(
      agentSettingsFactory
        .production()
        .transient({ organization, project, agent })
        .build({ revision: 2, instructions: "Newer helpful assistant instructions" }),
    )

    const response = await subject(validPayload)

    expectSchemaResponse(EvalConversationRunsRoutes.createOne, response, 201)
    expect(response.body.data.agentSettings.revision).toBe(2)
    const [run] = await repositories.evaluationConversationRunRepository.find()
    expect(run?.agentSettingsId).toBe(versionInProduction.id)
  })

  it("pins the version in production, not a newer draft, without a revision", async () => {
    const { organization, project, agent, agentSettings, validPayload } = await createContext()
    await repositories.agentSettingsRepository.save(
      agentSettingsFactory
        .draft()
        .transient({ organization, project, agent })
        .build({ revision: 2 }),
    )

    const response = await subject(validPayload)

    expectSchemaResponse(EvalConversationRunsRoutes.createOne, response, 201)
    expect(response.body.data.agentSettings.revision).toBe(agentSettings.revision)
  })

  it("answers 404 for a revision the agent does not have", async () => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, agentSettingsRevision: 999 }), 404)
    await expectNoRun()
  })

  it("answers 422 for a revision that is a draft", async () => {
    const { organization, project, agent, validPayload } = await createContext()
    await repositories.agentSettingsRepository.save(
      agentSettingsFactory
        .draft()
        .transient({ organization, project, agent })
        .build({ revision: 2 }),
    )

    expectResponse(
      await subject({ ...validPayload, agentSettingsRevision: 2 }),
      422,
      "Revision 2 is a draft and cannot be evaluated",
    )
    await expectNoRun()
  })

  it("answers 400 for a judge model behind a feature flag the project lacks", async () => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, judgeModel: AgentModel.Gemma4_26B }), 400)
    await expectNoRun()
  })

  it("answers 400 for a judge model past its deprecation date", async () => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, judgeModel: AgentModel.Gemini25Pro }), 400)
    await expectNoRun()
  })

  it("answers 422 for a judge model that does not exist", async () => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, judgeModel: "not-a-real-model" }), 422)
    await expectNoRun()
  })

  it("answers 404 for an unknown dataset", async () => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, datasetId: randomUUID() }), 404)
    await expectNoRun()
  })

  it("answers 404 for an unknown agent", async () => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, agentId: randomUUID() }), 404)
    await expectNoRun()
  })

  it("answers 422 for an agent that is not a conversation agent", async () => {
    const { validPayload } = await createContext("extraction")

    expectResponse(await subject(validPayload), 422)
    await expectNoRun()
  })

  // The old endpoint answered 422 for these: the schema now refuses them.
  it("answers 400 for judge instructions over the longest length", async () => {
    const { validPayload } = await createContext()

    const judgeInstructions = "a".repeat(CONVERSATION_RUN_JUDGE_INSTRUCTIONS_MAX_LENGTH + 1)
    expectResponse(await subject({ ...validPayload, judgeInstructions }), 400)
    await expectNoRun()
  })

  it("answers 400 for judge instructions that are not a text", async () => {
    const { validPayload } = await createContext()

    const response = await request({
      route: EvalConversationRunsRoutes.createOne,
      pathParams: { organizationId, projectId },
      body: { payload: { ...validPayload, judgeInstructions: 123 } },
      token: "token",
    })

    expectResponse(response, 400)
    await expectNoRun()
  })

  it("stores the description of the run, trimmed", async () => {
    const { validPayload } = await createContext()

    const response = await subject({ ...validPayload, description: "  Checks the new greeting  " })

    expectSchemaResponse(EvalConversationRunsRoutes.createOne, response, 201)
    expect(response.body.data.description).toBe("Checks the new greeting")
    const run = await repositories.evaluationConversationRunRepository.findOneByOrFail({
      id: response.body.data.id,
    })
    expect(run.description).toBe("Checks the new greeting")
  })

  it("creates a run with no description from a payload without one, as an earlier release sends", async () => {
    const { validPayload } = await createContext()
    const { description: _description, ...earlierPayload } = validPayload

    const response = await subject(earlierPayload)

    expectSchemaResponse(EvalConversationRunsRoutes.createOne, response, 201)
    expect(response.body.data.description).toBeNull()
  })

  it("answers 400 for a description that is too long", async () => {
    const { validPayload } = await createContext()

    const response = await subject({
      ...validPayload,
      description: "a".repeat(CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH + 1),
    })

    expectResponse(response, 400)
    await expectNoRun()
  })

  describe("its saved judge instructions", () => {
    it("points the run at the saved instructions it started from, unchanged", async () => {
      const context = await createContext()
      const saved = await saveInstruction(context)

      const response = await subject({
        ...context.validPayload,
        judgeInstructions: "Only grade the facts.",
        judgeInstructionId: saved.id,
      })

      expectSchemaResponse(EvalConversationRunsRoutes.createOne, response, 201)
      expect(response.body.data.judgeInstructionId).toBe(saved.id)
      expect(await repositories.evaluationJudgeInstructionRepository.count()).toBe(1)
      const run = await repositories.evaluationConversationRunRepository.findOneByOrFail({
        id: response.body.data.id,
      })
      expect(run.judgeInstructionId).toBe(saved.id)
    })

    it("saves changed instructions anew, by the caller, and keeps the ones it started from", async () => {
      const context = await createContext()
      const saved = await saveInstruction(context)

      const response = await subject({
        ...context.validPayload,
        judgeInstructions: "Only grade the facts. Accept a rounded price.",
        judgeInstructionId: saved.id,
      })

      expectSchemaResponse(EvalConversationRunsRoutes.createOne, response, 201)
      const created = await repositories.evaluationJudgeInstructionRepository.findOneByOrFail({
        content: "Only grade the facts. Accept a rounded price.",
      })
      expect(response.body.data.judgeInstructionId).toBe(created.id)
      expect(created).toMatchObject({ organizationId, projectId, createdByUserId: context.user.id })
      expect(
        await repositories.evaluationJudgeInstructionRepository.findOneByOrFail({ id: saved.id }),
      ).toMatchObject({ content: "Only grade the facts." })
    })

    it("points the run at nothing when it gives its judge no instructions", async () => {
      const context = await createContext()
      const saved = await saveInstruction(context)

      const response = await subject({
        ...context.validPayload,
        judgeInstructions: "   ",
        judgeInstructionId: saved.id,
      })

      expectSchemaResponse(EvalConversationRunsRoutes.createOne, response, 201)
      expect(response.body.data.judgeInstructionId).toBeNull()
      expect(await repositories.evaluationJudgeInstructionRepository.count()).toBe(1)
    })

    it("saves nothing for new instructions: they are saved once the run is over", async () => {
      const { validPayload } = await createContext()

      const response = await subject({ ...validPayload, judgeInstructions: "Be strict." })

      expectSchemaResponse(EvalConversationRunsRoutes.createOne, response, 201)
      expect(response.body.data.judgeInstructionId).toBeNull()
      expect(await repositories.evaluationJudgeInstructionRepository.count()).toBe(0)
    })

    it("answers 404 for saved instructions that do not exist, and creates no run", async () => {
      const { validPayload } = await createContext()

      const response = await subject({
        ...validPayload,
        judgeInstructions: "Be strict.",
        judgeInstructionId: randomUUID(),
      })

      expectResponse(response, 404)
      await expectNoRun()
    })

    it("answers 404 for saved instructions of another project, and creates no run", async () => {
      const context = await createContext()
      const otherProject = await repositories.projectRepository.save(
        projectFactory.transient({ organization: context.organization }).build(),
      )
      const saved = await saveInstruction({ ...context, project: otherProject })

      const response = await subject({
        ...context.validPayload,
        judgeInstructions: "Only grade the facts.",
        judgeInstructionId: saved.id,
      })

      expectResponse(response, 404)
      await expectNoRun()
    })
  })
})
