import { randomUUID } from "node:crypto"
import { AgentModel } from "@bayes-platform/api-contracts"
import {
  type ConversationRunSeriesInputDto,
  EVAL_REPEATED_RUNS_FEATURE_FLAG,
  EvalConversationRunSeriesRoutes,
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
import { agentSettingsFactory } from "@/domains/agents/settings/agent.settings.factory"
import { evaluationConversationDatasetSubsetFactory } from "@/domains/evaluations/conversation/datasets/subsets/evaluation-conversation-dataset-subset.factory"
import { evaluationJudgeInstructionFactory } from "@/domains/evaluations/conversation/judge-instructions/evaluation-judge-instruction.factory"
import { createDatasetWithRecords } from "@/domains/evaluations/conversation/runs/e2e-tests/conversation-dataset.helpers"
import { EVALUATION_CONVERSATION_RUN_BATCH_SERVICE } from "@/domains/evaluations/conversation/runs/evaluation-conversation-run-batch.interface"
import {
  addFeature,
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

describe("Evaluation conversation run series - createOne", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let expectActivityCreated: ReturnType<typeof bindExpectActivityCreated>

  let organizationId: string
  let projectId: string
  let authSubject = `oidc|${randomUUID()}`

  const mockEnqueueExecuteRun = jest.fn().mockResolvedValue(undefined)

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [EvalModule],
      applyOverrides: (moduleBuilder) =>
        setupUserGuardForTesting(moduleBuilder, () => authSubject)
          .overrideProvider(EVALUATION_CONVERSATION_RUN_BATCH_SERVICE)
          .useValue({
            enqueueExecuteRun: mockEnqueueExecuteRun,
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
    mockEnqueueExecuteRun.mockClear()
    authSubject = `oidc|${randomUUID()}`
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  /** A conversation agent, a dataset of three records, and the flag unless told otherwise. */
  const createContext = async ({ withFlag = true }: { withFlag?: boolean } = {}) => {
    const { organization, project, agent, agentSettings, user } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: "conversation" },
        agentSettings: { model: AgentModel._Mock },
      },
    )
    if (withFlag) {
      await addFeature({
        featureFlagRepository: repositories.featureFlagRepository,
        projectId: project.id,
        featureFlagKey: EVAL_REPEATED_RUNS_FEATURE_FLAG,
      })
    }
    const { dataset, records: datasetRecords } = await createDatasetWithRecords({
      getRepository: setup.getRepository,
      organization,
      project,
    })
    organizationId = organization.id
    projectId = project.id
    const validPayload: ConversationRunSeriesInputDto = {
      agentId: agent.id,
      agentSettingsRevision: null,
      datasetId: dataset.id,
      judgeModel: AgentModel.Gemini35Flash,
      judgeInstructions: null,
      judgeInstructionId: null,
      description: null,
      repetitions: 3,
      recordLimit: null,
    }
    return {
      organization,
      project,
      agent,
      agentSettings,
      dataset,
      datasetRecords,
      validPayload,
      user,
    }
  }

  const subject = (payload: unknown) =>
    request({
      route: EvalConversationRunSeriesRoutes.createOne,
      pathParams: { organizationId, projectId },
      body: { payload },
      token: "token",
    })

  const expectNothingCreated = async () => {
    expect(await repositories.evaluationConversationRunSeriesRepository.count()).toBe(0)
    expect(await repositories.evaluationConversationRunRepository.count()).toBe(0)
    expect(mockEnqueueExecuteRun).not.toHaveBeenCalled()
  }

  it("creates a series of pending runs at the positions 1 to 3, and starts them", async () => {
    const { agent, agentSettings, dataset, validPayload } = await createContext()

    const response = await subject({ ...validPayload, description: "  Checks the greeting  " })

    expectSchemaResponse(EvalConversationRunSeriesRoutes.createOne, response, 201)
    const series = await repositories.evaluationConversationRunSeriesRepository.find()
    expect(series).toHaveLength(1)
    const runs = await repositories.evaluationConversationRunRepository.find({
      order: { seriesPosition: "ASC" },
    })
    expect(runs.map((run) => run.seriesId)).toEqual([series[0]?.id, series[0]?.id, series[0]?.id])
    expect(response.body.data).toStrictEqual({
      id: series[0]?.id,
      evaluationConversationDatasetId: dataset.id,
      subsetId: null,
      agentId: agent.id,
      agentSettings: {
        instructions: agentSettings.instructions,
        model: agentSettings.model,
        revision: agentSettings.revision,
        providerOptions: agentSettings.providerOptions,
        documentsRagMode: agentSettings.documentsRagMode,
      },
      repetitions: 3,
      recordLimit: null,
      judgeModel: AgentModel.Gemini35Flash,
      judgeInstructions: null,
      judgeInstructionId: null,
      description: "Checks the greeting",
      status: "running",
      runs: runs.map((run, index) => ({
        id: run.id,
        position: index + 1,
        status: "pending",
        summary: null,
      })),
      createdAt: series[0]?.createdAt.getTime(),
      updatedAt: series[0]?.updatedAt.getTime(),
    })
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(3)
    await expectActivityCreated("evaluationConversationRunSeries.create", {
      organizationId,
      projectId,
    })
  })

  it("stores the record limit, and the runs ask only the oldest records", async () => {
    const { datasetRecords, validPayload } = await createContext()
    // The records were saved at once: they get distinct times of creation, in the array's order.
    const baseTime = Date.now() - 60_000
    for (const [index, datasetRecord] of datasetRecords.entries()) {
      await repositories.evaluationConversationDatasetRecordRepository.update(datasetRecord.id, {
        createdAt: new Date(baseTime + index * 1000),
      })
    }

    const response = await subject({ ...validPayload, repetitions: 2, recordLimit: 2 })

    expectSchemaResponse(EvalConversationRunSeriesRoutes.createOne, response, 201)
    expect(response.body.data.recordLimit).toBe(2)
    expect(response.body.data.runs).toHaveLength(2)
    const series = await repositories.evaluationConversationRunSeriesRepository.findOneByOrFail({
      id: response.body.data.id,
    })
    expect(series.datasetRecordIds).toEqual(
      datasetRecords.slice(0, 2).map((datasetRecord) => datasetRecord.id),
    )
  })

  describe("with a subset of the dataset", () => {
    /** A subset of the dataset, of the records given by their index in the dataset. */
    const createSubset = async (
      context: Awaited<ReturnType<typeof createContext>>,
      recordIndexes: number[],
    ) => {
      const subset = await repositories.evaluationConversationDatasetSubsetRepository.save(
        evaluationConversationDatasetSubsetFactory
          .transient({
            organization: context.organization,
            project: context.project,
            evaluationConversationDataset: context.dataset,
          })
          .build({ name: "Pricing" }),
      )
      for (const recordIndex of recordIndexes) {
        await repositories.evaluationConversationDatasetRecordRepository.update(
          context.datasetRecords[recordIndex]!.id,
          { evaluationConversationDatasetSubsetId: subset.id },
        )
      }
      return subset
    }

    it("stores the subset on the series and its runs, and fixes only its records", async () => {
      const context = await createContext()
      // The records were saved at once: they get distinct times of creation, in the array's order.
      const baseTime = Date.now() - 60_000
      for (const [index, datasetRecord] of context.datasetRecords.entries()) {
        await repositories.evaluationConversationDatasetRecordRepository.update(datasetRecord.id, {
          createdAt: new Date(baseTime + index * 1000),
        })
      }
      const subset = await createSubset(context, [0, 2])

      const response = await subject({
        ...context.validPayload,
        subsetId: subset.id,
        repetitions: 2,
      })

      expectSchemaResponse(EvalConversationRunSeriesRoutes.createOne, response, 201)
      expect(response.body.data.subsetId).toBe(subset.id)
      const series = await repositories.evaluationConversationRunSeriesRepository.findOneByOrFail({
        id: response.body.data.id,
      })
      expect(series.evaluationConversationDatasetSubsetId).toBe(subset.id)
      expect(series.datasetRecordIds).toEqual([
        context.datasetRecords[0]!.id,
        context.datasetRecords[2]!.id,
      ])
      const runs = await repositories.evaluationConversationRunRepository.find()
      expect(runs).toHaveLength(2)
      expect(runs.map((run) => run.evaluationConversationDatasetSubsetId)).toEqual([
        subset.id,
        subset.id,
      ])
      expect(mockEnqueueExecuteRun).toHaveBeenCalledWith(
        expect.objectContaining({
          datasetRecordIds: [context.datasetRecords[0]!.id, context.datasetRecords[2]!.id],
        }),
      )
    })

    it("asks only the first records of the subset with a record limit", async () => {
      const context = await createContext()
      const baseTime = Date.now() - 60_000
      for (const [index, datasetRecord] of context.datasetRecords.entries()) {
        await repositories.evaluationConversationDatasetRecordRepository.update(datasetRecord.id, {
          createdAt: new Date(baseTime + index * 1000),
        })
      }
      const subset = await createSubset(context, [1, 2])

      const response = await subject({
        ...context.validPayload,
        subsetId: subset.id,
        recordLimit: 1,
      })

      expectSchemaResponse(EvalConversationRunSeriesRoutes.createOne, response, 201)
      const series = await repositories.evaluationConversationRunSeriesRepository.findOneByOrFail({
        id: response.body.data.id,
      })
      expect(series.datasetRecordIds).toEqual([context.datasetRecords[1]!.id])
    })

    it("answers 404 for an unknown subset, as a single run does", async () => {
      const { validPayload } = await createContext()
      const unknownSubsetId = randomUUID()

      expectResponse(
        await subject({ ...validPayload, subsetId: unknownSubsetId }),
        404,
        `Evaluation dataset subset with id ${unknownSubsetId} not found`,
      )
      await expectNothingCreated()
    })

    it("answers 404 for a subset of another dataset", async () => {
      const context = await createContext()
      const { dataset: otherDataset } = await createDatasetWithRecords({
        getRepository: setup.getRepository,
        organization: context.organization,
        project: context.project,
      })
      const otherSubset = await createSubset({ ...context, dataset: otherDataset }, [])

      expectResponse(await subject({ ...context.validPayload, subsetId: otherSubset.id }), 404)
      await expectNothingCreated()
    })

    it("answers 422 for a subset with no record, as a single run does", async () => {
      const context = await createContext()
      const subset = await createSubset(context, [])

      expectResponse(await subject({ ...context.validPayload, subsetId: subset.id }), 422)
      await expectNothingCreated()
    })
  })

  it("points the series and its runs at the saved instructions it started from", async () => {
    const { organization, project, validPayload } = await createContext()
    const saved = await repositories.evaluationJudgeInstructionRepository.save(
      evaluationJudgeInstructionFactory
        .transient({ organization, project })
        .build({ content: "Only grade the facts." }),
    )

    const response = await subject({
      ...validPayload,
      judgeInstructions: "Only grade the facts.",
      judgeInstructionId: saved.id,
    })

    expectSchemaResponse(EvalConversationRunSeriesRoutes.createOne, response, 201)
    expect(response.body.data.judgeInstructionId).toBe(saved.id)
    const runs = await repositories.evaluationConversationRunRepository.find()
    expect(runs.map((run) => run.judgeInstructionId)).toEqual([saved.id, saved.id, saved.id])
  })

  it("answers 403 without the flag on the project, and creates nothing", async () => {
    const { validPayload } = await createContext({ withFlag: false })

    expectResponse(
      await subject(validPayload),
      403,
      "Repeated runs are not enabled on this project",
    )
    await expectNothingCreated()
  })

  it.each([1, 11, 2.5])("answers 400 for %p repetitions", async (repetitions) => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, repetitions }), 400)
    await expectNothingCreated()
  })

  it.each([0, 1.5])("answers 400 for a record limit of %p", async (recordLimit) => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, recordLimit }), 400)
    await expectNothingCreated()
  })

  it("answers 400 without repetitions", async () => {
    const { validPayload } = await createContext()
    const { repetitions: _repetitions, ...payload } = validPayload

    expectResponse(await subject(payload), 400)
    await expectNothingCreated()
  })

  it("answers 404 for a revision the agent does not have", async () => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, agentSettingsRevision: 999 }), 404)
    await expectNothingCreated()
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
    await expectNothingCreated()
  })

  it("answers 400 for a judge model behind a feature flag the project lacks", async () => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, judgeModel: AgentModel.Gemma4_26B }), 400)
    await expectNothingCreated()
  })

  it("answers 422 for a judge model that does not exist", async () => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, judgeModel: "not-a-real-model" }), 422)
    await expectNothingCreated()
  })

  it("answers 404 for saved instructions of another project", async () => {
    const { organization, validPayload } = await createContext()
    const otherProject = await repositories.projectRepository.save(
      projectFactory.transient({ organization }).build(),
    )
    const saved = await repositories.evaluationJudgeInstructionRepository.save(
      evaluationJudgeInstructionFactory
        .transient({ organization, project: otherProject })
        .build({ content: "Only grade the facts." }),
    )

    expectResponse(
      await subject({
        ...validPayload,
        judgeInstructions: "Only grade the facts.",
        judgeInstructionId: saved.id,
      }),
      404,
    )
    await expectNothingCreated()
  })

  it("answers 404 for an unknown dataset", async () => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, datasetId: randomUUID() }), 404)
    await expectNothingCreated()
  })
})
