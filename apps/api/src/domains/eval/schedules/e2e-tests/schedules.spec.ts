import { randomUUID } from "node:crypto"
import { AgentModel } from "@bayes-platform/api-contracts"
import {
  type ConversationRunSeriesInputDto,
  EVAL_REPEATED_RUNS_FEATURE_FLAG,
  EVAL_SCHEDULED_RUNS_FEATURE_FLAG,
  EvalConversationRunsRoutes,
  EvalConversationSchedulesRoutes,
  EvalExtractionSchedulesRoutes,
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
import { evaluationConversationDatasetSubsetFactory } from "@/domains/evaluations/conversation/datasets/subsets/evaluation-conversation-dataset-subset.factory"
import { evaluationJudgeInstructionFactory } from "@/domains/evaluations/conversation/judge-instructions/evaluation-judge-instruction.factory"
import { createDatasetWithRecords } from "@/domains/evaluations/conversation/runs/e2e-tests/conversation-dataset.helpers"
import { EVALUATION_CONVERSATION_RUN_BATCH_SERVICE } from "@/domains/evaluations/conversation/runs/evaluation-conversation-run-batch.interface"
import { SERIES_KEY_MAPPING } from "@/domains/evaluations/extraction/run-series/e2e-tests/extraction-run-series.helpers"
import { createDatasetWithCsvRecords } from "@/domains/evaluations/extraction/runs/e2e-tests/csv-dataset.helpers"
import { EVALUATION_EXTRACTION_RUN_BATCH_SERVICE } from "@/domains/evaluations/extraction/runs/evaluation-extraction-run-batch.interface"
import {
  addFeature,
  createOrganizationWithAgent,
  OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
} from "@/domains/organizations/organization.factory"
import { setupUserGuardForTesting } from "../../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../../test/rbac-test.helpers"
import {
  expectSchemaResponse,
  type SchemaRequester,
  testSchemaRequester,
} from "../../../../../test/schema-request"
import { EvalModule } from "../../eval.module"
import { EvaluationScheduleRepository } from "../evaluation-schedule.repository"
import { EvaluationScheduleService, nextOccurrence } from "../evaluation-schedule.service"

describe("Evaluation schedules", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
  let authSubject = `oidc|${randomUUID()}`

  const mockEnqueueExecuteRun = jest.fn().mockResolvedValue(undefined)

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [EvalModule],
      applyOverrides: (moduleBuilder) =>
        setupUserGuardForTesting(moduleBuilder, () => authSubject)
          .overrideProvider(EVALUATION_EXTRACTION_RUN_BATCH_SERVICE)
          .useValue({ enqueueExecuteRun: mockEnqueueExecuteRun })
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
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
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
    const { dataset } = await createDatasetWithRecords({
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

      validPayload,
    }
  }

  const subject = (payload: unknown) =>
    request({
      route: EvalConversationSchedulesRoutes.createOne,
      pathParams: { organizationId, projectId },
      body: { payload },
      token: "token",
    })

  const weekly = { weekday: 2, time: "20:00", timeZone: "Europe/Paris" }
  const enable = () =>
    addFeature({
      featureFlagRepository: repositories.featureFlagRepository,
      projectId,
      featureFlagKey: EVAL_SCHEDULED_RUNS_FEATURE_FLAG,
    })
  const list = () =>
    request({
      route: EvalConversationSchedulesRoutes.getAll,
      pathParams: { organizationId, projectId },
      token: "token",
    })
  const week = 7 * 24 * 60 * 60 * 1000
  it("keeps local time across daylight saving changes", () => {
    expect(nextOccurrence(weekly, new Date("2026-03-24T19:00Z")).toISOString()).toBe(
      "2026-03-31T18:00:00.000Z",
    )
  })

  it("requires the project flags and accepts only production", async () => {
    const { validPayload } = await createContext({ withFlag: false })
    const payload = { ...validPayload, ...weekly, kind: "conversation", repetitions: 1 }
    expect((await subject(payload)).status).toBe(403)
    await enable()
    expect((await subject({ ...payload, repetitions: 5 })).status).toBe(403)
    for (const invalid of [
      { agentSettingsRevision: 3 },
      { weekday: 7 },
      { time: "24:01" },
      { timeZone: "unknown" },
      { repetitions: 11 },
    ]) {
      expect((await subject({ ...payload, ...invalid })).status).toBe(400)
    }
    expectSchemaResponse(EvalConversationSchedulesRoutes.createOne, await subject(payload), 201)
  })

  it("claims a slot once, skips unchanged production and runs five times on the next release", async () => {
    const { organization, project, agent, agentSettings, validPayload } = await createContext()
    await enable()
    const response = await subject({
      ...validPayload,
      ...weekly,
      kind: "conversation",
      repetitions: 5,
    })
    expectSchemaResponse(EvalConversationSchedulesRoutes.createOne, response, 201)
    const { id, nextRunAt } = response.body.data
    const service = app.get(EvaluationScheduleService)
    await service.runDue(new Date(nextRunAt - 1))
    expect(mockEnqueueExecuteRun).not.toHaveBeenCalled()
    await Promise.all([service.runDue(new Date(nextRunAt)), service.runDue(new Date(nextRunAt))])
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(5)
    const next = await list()
    expectSchemaResponse(EvalConversationSchedulesRoutes.getAll, next, 200)
    expect(next.body.data[0]?.lastRunAt).toBe(nextRunAt)
    const second = next.body.data[0]?.nextRunAt ?? 0
    await service.runDue(new Date(second))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(5)
    await repositories.agentSettingsRepository.update(agentSettings.id, { isProduction: false })
    const published = await repositories.agentSettingsRepository.save(
      agentSettingsFactory
        .production()
        .transient({ organization, project, agent })
        .build({ revision: 2 }),
    )
    await service.runDue(new Date(second + week + 3600000))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(10)
    expect(
      await repositories.evaluationConversationRunRepository.countBy({
        agentSettingsId: published.id,
      }),
    ).toBe(5)
    const deleted = await request({
      route: EvalConversationSchedulesRoutes.deleteOne,
      pathParams: { organizationId, projectId, scheduleId: id },
      token: "token",
    })
    expectSchemaResponse(EvalConversationSchedulesRoutes.deleteOne, deleted, 200)
    expect((await list()).body.data).toEqual([])
  })

  it("tracks the last version per schedule and ignores unpublished versions", async () => {
    const { validPayload, organization, project, agent } = await createContext({ withFlag: false })
    await enable()
    const payload = { ...validPayload, ...weekly, kind: "conversation", repetitions: 1 }
    const first = await subject(payload)
    const second = await subject({ ...payload, time: "21:00" })
    const service = app.get(EvaluationScheduleService)
    const later = Math.max(first.body.data.nextRunAt, second.body.data.nextRunAt)
    await service.runDue(new Date(later))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(2)
    await repositories.agentSettingsRepository.save(
      agentSettingsFactory.transient({ organization, project, agent }).build({ revision: 2 }),
    )
    await service.runDue(new Date(later + week + 3600000))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(2)
  })
  it("cleans up a schedule with its dataset", async () => {
    const { validPayload, dataset } = await createContext()
    await enable()
    const response = await subject({ ...validPayload, ...weekly, kind: "conversation" })
    expectSchemaResponse(EvalConversationSchedulesRoutes.createOne, response, 201)
    await repositories.evaluationConversationDatasetRepository.delete(dataset.id)
    expect((await list()).body.data).toEqual([])
  })

  it("rechecks both flags at dispatch and leaves a skipped version eligible", async () => {
    const { validPayload } = await createContext()
    await enable()
    const response = await subject({ ...validPayload, ...weekly, kind: "conversation" })
    const service = app.get(EvaluationScheduleService)
    let tick = response.body.data.nextRunAt
    for (const featureFlagKey of [
      EVAL_SCHEDULED_RUNS_FEATURE_FLAG,
      EVAL_REPEATED_RUNS_FEATURE_FLAG,
    ]) {
      await repositories.featureFlagRepository.update(
        { projectId, featureFlagKey },
        { enabled: false },
      )
      await service.runDue(new Date(tick))
      expect(mockEnqueueExecuteRun).not.toHaveBeenCalled()
      await repositories.featureFlagRepository.update(
        { projectId, featureFlagKey },
        { enabled: true },
      )
      tick += week + 3600000
    }
    await service.runDue(new Date(tick))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(3)
  })

  it("retries a failed enqueue after one minute with the original run ID", async () => {
    const { validPayload } = await createContext({ withFlag: false })
    await enable()
    const response = await subject({
      ...validPayload,
      ...weekly,
      kind: "conversation",
      repetitions: 1,
    })
    const service = app.get(EvaluationScheduleService)
    mockEnqueueExecuteRun.mockRejectedValueOnce(new Error("Queue unavailable"))
    await service.runDue(new Date(response.body.data.nextRunAt))
    expect(await repositories.evaluationConversationRunRepository.count()).toBe(1)
    expect((await list()).body.data[0]).toMatchObject({ status: "retrying", lastRunAt: null })
    await service.runDue(new Date(response.body.data.nextRunAt + 59999))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(1)
    await service.runDue(new Date(response.body.data.nextRunAt + 60000))
    expect(mockEnqueueExecuteRun.mock.calls[0]).toEqual(mockEnqueueExecuteRun.mock.calls[1])
    expect((await list()).body.data[0]?.status).toBe("launched")
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(2)
    expect(await repositories.evaluationConversationRunRepository.count()).toBe(1)
  })

  it("resumes a partially queued series without recreating or re-enqueuing the acknowledged runs", async () => {
    const { validPayload } = await createContext()
    await enable()
    const {
      body: {
        data: { nextRunAt },
      },
    } = await subject({ ...validPayload, ...weekly, kind: "conversation", repetitions: 5 })
    const service = app.get(EvaluationScheduleService)
    mockEnqueueExecuteRun
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("Redis interrupted"))
    await service.runDue(new Date(nextRunAt))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(3)
    await Promise.all([
      service.runDue(new Date(nextRunAt + 60000)),
      service.runDue(new Date(nextRunAt + 60000)),
    ])
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(6)
    expect(mockEnqueueExecuteRun.mock.calls[2]).toEqual(mockEnqueueExecuteRun.mock.calls[3])
    expect(
      new Set(mockEnqueueExecuteRun.mock.calls.map(([job]) => job.evaluationConversationRunId))
        .size,
    ).toBe(5)
    expect(await repositories.evaluationConversationRunSeriesRepository.count()).toBe(1)
    expect(await repositories.evaluationConversationRunRepository.count()).toBe(5)
  })

  it("rolls back the series if its dispatch cannot be saved and retries next minute", async () => {
    const { validPayload } = await createContext()
    await enable()
    const {
      body: {
        data: { nextRunAt },
      },
    } = await subject({ ...validPayload, ...weekly, kind: "conversation" })
    const service = app.get(EvaluationScheduleService)
    const repo = app.get(EvaluationScheduleRepository)
    const advance = repo.advance.bind(repo)
    const failure = jest.spyOn(repo, "advance").mockImplementation((schedule, expected, fields) => {
      if (fields.status === "dispatching") throw new Error("Write failed")
      return advance(schedule, expected, fields)
    })
    try {
      await service.runDue(new Date(nextRunAt))
    } finally {
      failure.mockRestore()
    }
    expect(mockEnqueueExecuteRun).not.toHaveBeenCalled()
    expect(await repositories.evaluationConversationRunSeriesRepository.count()).toBe(0)
    expect(await repositories.evaluationConversationRunRepository.count()).toBe(0)
    await service.runDue(new Date(nextRunAt + 60000))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(3)
    expect(await repositories.evaluationConversationRunSeriesRepository.count()).toBe(1)
  })

  it("does not submit a running job again when its queue acknowledgement was lost", async () => {
    const { validPayload } = await createContext()
    await enable()
    const {
      body: {
        data: { nextRunAt },
      },
    } = await subject({ ...validPayload, ...weekly, kind: "conversation", repetitions: 1 })
    const service = app.get(EvaluationScheduleService)
    mockEnqueueExecuteRun.mockImplementationOnce(async ({ evaluationConversationRunId }) => {
      await repositories.evaluationConversationRunRepository.update(evaluationConversationRunId, {
        status: "running",
      })
      throw new Error("Acknowledgement lost")
    })
    await service.runDue(new Date(nextRunAt))
    expect((await list()).body.data[0]?.status).toBe("retrying")
    await service.runDue(new Date(nextRunAt + 60000))
    expect((await list()).body.data[0]?.status).toBe("launched")
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(1)
    expect(await repositories.evaluationConversationRunRepository.count()).toBe(1)
  })

  it("recovers after the queue accepted all jobs but recording the launch failed", async () => {
    const { validPayload, agentSettings } = await createContext()
    await enable()
    const response = await subject({
      ...validPayload,
      ...weekly,
      kind: "conversation",
      description: "Weekly accuracy",
      recordLimit: 2,
      judgeInstructions: "Check the entire answer",
    })
    expect(response.body.data).toMatchObject({
      description: "Weekly accuracy",
      recordLimit: 2,
      judgeInstructions: "Check the entire answer",
      status: "waiting",
    })
    const { nextRunAt } = response.body.data
    const service = app.get(EvaluationScheduleService)
    const repo = app.get(EvaluationScheduleRepository)
    const advance = repo.advance.bind(repo)
    const failure = jest.spyOn(repo, "advance").mockImplementation((schedule, expected, fields) => {
      if (fields.status === "launched") throw new Error("Write failed")
      return advance(schedule, expected, fields)
    })
    try {
      await service.runDue(new Date(nextRunAt))
    } finally {
      failure.mockRestore()
    }
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(3)
    await service.runDue(new Date(nextRunAt + 60000))
    expect((await list()).body.data[0]).toMatchObject({
      status: "launched",
      lastRevision: agentSettings.revision,
    })
    await service.runDue(new Date(nextRunAt + week + 3600000))
    expect((await list()).body.data[0]?.status).toBe("unchanged")
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(3)
    expect(await repositories.evaluationConversationRunSeriesRepository.count()).toBe(1)
  })

  it.each([
    false,
    true,
  ])("does not consume a version for an empty selection (subset %s)", async (useSubset) => {
    const { validPayload, dataset, organization, project } = await createContext()
    const records = repositories.evaluationConversationDatasetRecordRepository
    const where = { evaluationConversationDatasetId: dataset.id }
    if (useSubset) {
      const subset = await repositories.evaluationConversationDatasetSubsetRepository.save(
        evaluationConversationDatasetSubsetFactory
          .transient({ organization, project, evaluationConversationDataset: dataset })
          .build({ name: "Pricing" }),
      )
      await records.update(where, { evaluationConversationDatasetSubsetId: subset.id })
      validPayload.subsetId = subset.id
    }
    await enable()
    const response = await subject({
      ...validPayload,
      ...weekly,
      kind: "conversation",
      repetitions: 1,
    })
    await records.softDelete(where)
    const service = app.get(EvaluationScheduleService)
    await service.runDue(new Date(response.body.data.nextRunAt))
    expect((await list()).body.data[0]).toMatchObject({
      status: "empty",
      lastRevision: null,
      lastRunAt: null,
    })
    expect(await repositories.evaluationConversationRunRepository.count()).toBe(0)
    await records.restore(where)
    await service.runDue(new Date(response.body.data.nextRunAt + week + 3600000))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(1)
  })

  const extraction = async (repetitions: number) => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: "extraction" },
        agentSettings: {
          model: AgentModel._Mock,
          outputJsonSchema: { type: "object", properties: { answer: { type: "string" } } },
        },
      },
    )
    organizationId = organization.id
    projectId = project.id
    await enable()
    if (repetitions > 1)
      await addFeature({
        featureFlagRepository: repositories.featureFlagRepository,
        projectId,
        featureFlagKey: EVAL_REPEATED_RUNS_FEATURE_FLAG,
      })
    const { dataset } = await createDatasetWithCsvRecords({
      getRepository: setup.getRepository,
      organization,
      project,
    })
    const response = await request({
      route: EvalExtractionSchedulesRoutes.createOne,
      pathParams: { organizationId, projectId },
      token: "token",
      body: {
        payload: {
          ...weekly,
          agentId: agent.id,
          agentSettingsRevision: null,
          evaluationExtractionDatasetId: dataset.id,
          keyMapping: SERIES_KEY_MAPPING,
          kind: "extraction",
          recordLimit: 2,
          repetitions,
        },
      },
    })
    expectSchemaResponse(EvalExtractionSchedulesRoutes.createOne, response, 201)
    expect(response.body.data.keyMapping).toEqual(SERIES_KEY_MAPPING)

    return { organization, project, agent, agentSettings, response, dataset }
  }
  const extractionList = () =>
    request({
      route: EvalExtractionSchedulesRoutes.getAll,
      pathParams: { organizationId, projectId },
      token: "token",
    })

  it.each([
    { keys: ["renamed"] },
    { keys: ["answer", "extra"] },
  ])("skips an incompatible production schema ($keys)", async ({ keys }) => {
    const { organization, project, agent, agentSettings, response } = await extraction(1)
    await repositories.agentSettingsRepository.update(agentSettings.id, { isProduction: false })
    const properties = Object.fromEntries(keys.map((key) => [key, { type: "string" }]))
    await repositories.agentSettingsRepository.save(
      agentSettingsFactory
        .production()
        .transient({ organization, project, agent })
        .build({ revision: 2, outputJsonSchema: { type: "object", properties } }),
    )
    await app.get(EvaluationScheduleService).runDue(new Date(response.body.data.nextRunAt))
    expect((await extractionList()).body.data[0]).toMatchObject({
      status: "incompatible",
      lastRevision: null,
    })
    expect(mockEnqueueExecuteRun).not.toHaveBeenCalled()
  })

  it("skips a scored column that is no longer a target", async () => {
    const { dataset, response } = await extraction(1)
    const schemaMapping = structuredClone(dataset.schemaMapping)
    for (const column of Object.values(schemaMapping)) {
      if (column.role === "target") column.role = "ignore"
    }
    await repositories.evaluationExtractionDatasetRepository.update(dataset.id, { schemaMapping })
    await app.get(EvaluationScheduleService).runDue(new Date(response.body.data.nextRunAt))
    expect((await extractionList()).body.data[0]?.status).toBe("incompatible")
    expect(mockEnqueueExecuteRun).not.toHaveBeenCalled()
  })

  it("leaves an empty extraction eligible for the following week", async () => {
    const { dataset, response } = await extraction(1)
    const records = repositories.evaluationExtractionDatasetRecordRepository
    const where = { evaluationExtractionDatasetId: dataset.id }
    await records.softDelete(where)
    const service = app.get(EvaluationScheduleService)
    await service.runDue(new Date(response.body.data.nextRunAt))
    expect((await extractionList()).body.data[0]).toMatchObject({
      status: "empty",
      lastRunAt: null,
    })
    expect(await repositories.evaluationExtractionRunRepository.count()).toBe(0)
    await records.restore(where)
    await service.runDue(new Date(response.body.data.nextRunAt + week + 3600000))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(1)
  })

  it.each([
    1, 10,
  ])("starts %i extraction runs and skips the same production version next week", async (repetitions) => {
    const { response, agentSettings } = await extraction(repetitions)
    await app.get(EvaluationScheduleService).runDue(new Date(response.body.data.nextRunAt))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(repetitions)
    await app
      .get(EvaluationScheduleService)
      .runDue(new Date(response.body.data.nextRunAt + week + 3600000))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(repetitions)
    expect(
      await repositories.evaluationExtractionRunRepository.countBy({
        agentSettingsId: agentSettings.id,
      }),
    ).toBe(repetitions)
  })

  it.each([
    0, 2,
  ])("cancels only unsent runs when deleting a schedule after %i acknowledgements", async (sent) => {
    const { validPayload } = await createContext()
    await enable()
    const { id, nextRunAt } = (
      await subject({ ...validPayload, ...weekly, kind: "conversation", repetitions: 5 })
    ).body.data
    const service = app.get(EvaluationScheduleService)
    for (let i = 0; i < sent; i++) mockEnqueueExecuteRun.mockResolvedValueOnce(undefined)
    mockEnqueueExecuteRun.mockRejectedValueOnce(new Error("Queue unavailable"))
    await service.runDue(new Date(nextRunAt))
    expect((await list()).body.data[0]?.status).toBe("retrying")
    const deleted = await request({
      route: EvalConversationSchedulesRoutes.deleteOne,
      pathParams: { organizationId, projectId, scheduleId: id },
      token: "token",
    })
    expect(deleted.status).toBe(200)
    await service.runDue(new Date(nextRunAt + week + 3600000))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(sent + 1)
    const runs = await repositories.evaluationConversationRunRepository.find({
      order: { seriesPosition: "ASC" },
    })
    expect(runs.map((run) => run.status)).toEqual([
      ...Array(sent).fill("pending"),
      ...Array(5 - sent).fill("cancelled"),
    ])
  })

  it("preserves an extraction that started despite a lost acknowledgement when removing its schedule", async () => {
    const { response } = await extraction(3)
    const { id, nextRunAt } = response.body.data
    mockEnqueueExecuteRun.mockImplementationOnce(async ({ evaluationExtractionRunId }) => {
      await repositories.evaluationExtractionRunRepository.update(evaluationExtractionRunId, {
        status: "running",
      })
      throw new Error("Acknowledgement lost")
    })
    await app.get(EvaluationScheduleService).runDue(new Date(nextRunAt))
    const deleted = await request({
      route: EvalExtractionSchedulesRoutes.deleteOne,
      pathParams: { organizationId, projectId, scheduleId: id },
      token: "token",
    })
    expect(deleted.status).toBe(200)
    const runs = await repositories.evaluationExtractionRunRepository.find({
      order: { seriesPosition: "ASC" },
    })
    expect(runs.map((run) => run.status)).toEqual(["running", "cancelled", "cancelled"])
  })

  it("keeps the production version eligible when the pending run was deleted before retry", async () => {
    const { validPayload } = await createContext()
    await enable()
    const { nextRunAt } = (
      await subject({ ...validPayload, ...weekly, kind: "conversation", repetitions: 1 })
    ).body.data
    const service = app.get(EvaluationScheduleService)
    mockEnqueueExecuteRun.mockRejectedValueOnce(new Error("Queue unavailable"))
    await service.runDue(new Date(nextRunAt))
    const run = await repositories.evaluationConversationRunRepository.findOneByOrFail({
      status: "pending",
    })
    const deleted = await request({
      route: EvalConversationRunsRoutes.deleteOne,
      pathParams: { organizationId, projectId, evaluationConversationRunId: run.id },
      token: "token",
    })
    expect(deleted.status).toBe(200)
    await service.runDue(new Date(nextRunAt + 60000))
    expect((await list()).body.data[0]).toMatchObject({
      status: "failed",
      lastRevision: null,
      lastRunAt: null,
    })
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(1)
    await service.runDue(new Date(nextRunAt + week + 3600000))
    expect(await repositories.evaluationConversationRunRepository.count()).toBe(1)
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(2)
    expect((await list()).body.data[0]?.status).toBe("launched")
  })

  it("preserves the previous revision when a run disappears during the last enqueue", async () => {
    const { validPayload, organization, project, agent, agentSettings } = await createContext()
    await enable()
    const { nextRunAt } = (
      await subject({ ...validPayload, ...weekly, kind: "conversation", repetitions: 1 })
    ).body.data
    const service = app.get(EvaluationScheduleService)
    await service.runDue(new Date(nextRunAt))
    await repositories.agentSettingsRepository.update(agentSettings.id, { isProduction: false })
    await repositories.agentSettingsRepository.save(
      agentSettingsFactory
        .production()
        .transient({ organization, project, agent })
        .build({ revision: 2 }),
    )
    mockEnqueueExecuteRun.mockImplementationOnce(async ({ evaluationConversationRunId }) => {
      await repositories.evaluationConversationRunRepository.delete(evaluationConversationRunId)
    })
    await service.runDue(new Date(nextRunAt + week + 3600000))
    expect((await list()).body.data[0]).toMatchObject({
      status: "failed",
      lastRevision: agentSettings.revision,
      lastRunAt: nextRunAt,
    })
    await service.runDue(new Date(nextRunAt + 2 * week + 3600000))
    expect((await list()).body.data[0]).toMatchObject({ status: "launched", lastRevision: 2 })
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(3)
  })

  it("abandons a cancelled extraction series on retry even when the first job was acknowledged", async () => {
    const { response } = await extraction(3)
    const { nextRunAt } = response.body.data
    const service = app.get(EvaluationScheduleService)
    mockEnqueueExecuteRun
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("Queue unavailable"))
    await service.runDue(new Date(nextRunAt))
    const repo = repositories.evaluationExtractionRunRepository
    await repo.update({ seriesPosition: 1 }, { status: "cancelled" })
    await service.runDue(new Date(nextRunAt + 60000))
    expect((await extractionList()).body.data[0]).toMatchObject({
      status: "failed",
      lastRevision: null,
      lastRunAt: null,
    })
    expect(await repo.countBy({ status: "cancelled" })).toBe(3)
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(2)
    await service.runDue(new Date(nextRunAt + week + 3600000))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(5)
  })

  it.each([
    1, 3,
  ])("reuses edited judge instructions across releases with %i repetitions", async (repetitions) => {
    const { validPayload, organization, project, agent, agentSettings } = await createContext()
    await enable()
    const repo = repositories.evaluationJudgeInstructionRepository
    const instruction = await repo.save(
      evaluationJudgeInstructionFactory
        .transient({ organization, project })
        .build({ content: "Original" }),
    )
    const { nextRunAt } = (
      await subject({
        ...validPayload,
        ...weekly,
        kind: "conversation",
        repetitions,
        judgeInstructionId: instruction.id,
        judgeInstructions: "Edited",
      })
    ).body.data
    const service = app.get(EvaluationScheduleService)
    await service.runDue(new Date(nextRunAt))
    const edited = await repo.findOneByOrFail({ content: "Edited" })
    await repositories.agentSettingsRepository.update(agentSettings.id, { isProduction: false })
    await repositories.agentSettingsRepository.save(
      agentSettingsFactory
        .production()
        .transient({ organization, project, agent })
        .build({ revision: 2 }),
    )
    await service.runDue(new Date(nextRunAt + week + 3600000))
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(2 * repetitions)
    expect(await repo.countBy({ content: "Edited" })).toBe(1)
    expect(
      await repositories.evaluationConversationRunRepository.countBy({
        judgeInstructionId: edited.id,
      }),
    ).toBe(2 * repetitions)
  })
})
