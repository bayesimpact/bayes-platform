import { randomUUID } from "node:crypto"
import { AgentModel } from "@bayes-platform/api-contracts"
import {
  EVAL_REPEATED_RUNS_FEATURE_FLAG,
  EvalExtractionRunSeriesRoutes,
  type ExtractionRunSeriesInputDto,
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
import { evaluationExtractionDatasetFactory } from "@/domains/evaluations/extraction/datasets/evaluation-extraction-dataset.factory"
import { SERIES_KEY_MAPPING } from "@/domains/evaluations/extraction/run-series/e2e-tests/extraction-run-series.helpers"
import { createDatasetWithCsvRecords } from "@/domains/evaluations/extraction/runs/e2e-tests/csv-dataset.helpers"
import { EVALUATION_EXTRACTION_RUN_BATCH_SERVICE } from "@/domains/evaluations/extraction/runs/evaluation-extraction-run-batch.interface"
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

describe("Evaluation extraction run series - createOne", () => {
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
          .overrideProvider(EVALUATION_EXTRACTION_RUN_BATCH_SERVICE)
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

  /** An extraction agent, a dataset of three records, and the flag unless told otherwise. */
  const createContext = async ({
    withFlag = true,
    agentType = "extraction",
  }: {
    withFlag?: boolean
    agentType?: "conversation" | "extraction"
  } = {}) => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: agentType },
        agentSettings: {
          outputJsonSchema: { type: "object", properties: { answer: { type: "string" } } },
          model: AgentModel._Mock,
          instructions: "Published instructions",
        },
      },
    )
    if (withFlag) {
      await addFeature({
        featureFlagRepository: repositories.featureFlagRepository,
        projectId: project.id,
        featureFlagKey: EVAL_REPEATED_RUNS_FEATURE_FLAG,
      })
    }
    const { dataset, records: datasetRecords } = await createDatasetWithCsvRecords({
      getRepository: setup.getRepository,
      organization,
      project,
    })
    organizationId = organization.id
    projectId = project.id
    const validPayload: ExtractionRunSeriesInputDto = {
      evaluationExtractionDatasetId: dataset.id,
      agentId: agent.id,
      agentSettingsRevision: null,
      keyMapping: SERIES_KEY_MAPPING,
      repetitions: 3,
      recordLimit: null,
    }
    return { organization, project, agent, agentSettings, dataset, datasetRecords, validPayload }
  }

  const subject = (payload: unknown) =>
    request({
      route: EvalExtractionRunSeriesRoutes.createOne,
      pathParams: { organizationId, projectId },
      body: { payload },
      token: "token",
    })

  const expectNothingCreated = async () => {
    expect(await repositories.evaluationExtractionRunSeriesRepository.count()).toBe(0)
    expect(await repositories.evaluationExtractionRunRepository.count()).toBe(0)
    expect(mockEnqueueExecuteRun).not.toHaveBeenCalled()
  }

  it("creates a series of pending runs at the positions 1 to 3, and starts them", async () => {
    const { agent, agentSettings, dataset, validPayload } = await createContext()

    const response = await subject(validPayload)

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.createOne, response, 201)
    const series = await repositories.evaluationExtractionRunSeriesRepository.find()
    expect(series).toHaveLength(1)
    const runs = await repositories.evaluationExtractionRunRepository.find({
      order: { seriesPosition: "ASC" },
    })
    expect(runs.map((run) => run.seriesId)).toEqual([series[0]?.id, series[0]?.id, series[0]?.id])
    expect(response.body.data).toStrictEqual({
      id: series[0]?.id,
      evaluationExtractionDatasetId: dataset.id,
      agentId: agent.id,
      agentSettings: {
        instructions: agentSettings.instructions,
        model: agentSettings.model,
        revision: agentSettings.revision,
        providerOptions: agentSettings.providerOptions,
        documentsRagMode: agentSettings.documentsRagMode,
      },
      keyMapping: SERIES_KEY_MAPPING,
      repetitions: 3,
      recordLimit: null,
      description: null,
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
    expect(runs.map((run) => run.agentSettingsId)).toEqual([
      agentSettings.id,
      agentSettings.id,
      agentSettings.id,
    ])
    expect(mockEnqueueExecuteRun).toHaveBeenCalledTimes(3)
    await expectActivityCreated("evaluationExtractionRunSeries.create", {
      organizationId,
      projectId,
    })
  })

  it("stores the record limit, and the runs ask only the oldest records", async () => {
    const { datasetRecords, validPayload } = await createContext()
    // The records were saved at once: they get distinct times of creation, in the array's order.
    const baseTime = Date.now() - 60_000
    for (const [index, datasetRecord] of datasetRecords.entries()) {
      await repositories.evaluationExtractionDatasetRecordRepository.update(datasetRecord.id, {
        createdAt: new Date(baseTime + index * 1000),
      })
    }

    const response = await subject({ ...validPayload, repetitions: 2, recordLimit: 2 })

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.createOne, response, 201)
    expect(response.body.data.recordLimit).toBe(2)
    expect(response.body.data.runs).toHaveLength(2)
    const series = await repositories.evaluationExtractionRunSeriesRepository.findOneByOrFail({
      id: response.body.data.id,
    })
    expect(series.datasetRecordIds).toEqual(
      datasetRecords.slice(0, 2).map((datasetRecord) => datasetRecord.id),
    )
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

    expectSchemaResponse(EvalExtractionRunSeriesRoutes.createOne, response, 201)
    expect(response.body.data.agentSettings.revision).toBe(agentSettings.revision)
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

  it("answers 400 for no field in the key mapping", async () => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, keyMapping: [] }), 400)
    await expectNothingCreated()
  })

  it("answers 404 for a revision the agent does not have", async () => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, agentSettingsRevision: 999 }), 404)
    await expectNothingCreated()
  })

  it("answers 422 for a revision that is archived", async () => {
    const { organization, project, agent, validPayload } = await createContext()
    await repositories.agentSettingsRepository.save(
      agentSettingsFactory
        .transient({ organization, project, agent })
        .build({ revision: 2, isArchived: true }),
    )

    expectResponse(
      await subject({ ...validPayload, agentSettingsRevision: 2 }),
      422,
      "Revision 2 is archived and cannot be run",
    )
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

  it.each([0, -1, 2147483648])("answers 422 for the revision %s", async (revision) => {
    const { validPayload } = await createContext()

    expectResponse(await subject({ ...validPayload, agentSettingsRevision: revision }), 422)
    await expectNothingCreated()
  })

  it("answers 404 for an unknown dataset", async () => {
    const { validPayload } = await createContext()

    expectResponse(
      await subject({ ...validPayload, evaluationExtractionDatasetId: randomUUID() }),
      404,
    )
    await expectNothingCreated()
  })

  it("answers 422 for a dataset with no records", async () => {
    const { organization, project, validPayload } = await createContext()
    const emptyDataset = await repositories.evaluationExtractionDatasetRepository.save(
      evaluationExtractionDatasetFactory.transient({ organization, project }).build({
        schemaMapping: {},
      }),
    )

    expectResponse(
      await subject({ ...validPayload, evaluationExtractionDatasetId: emptyDataset.id }),
      422,
    )
    await expectNothingCreated()
  })

  it("answers 422 for an agent that is not an extraction agent", async () => {
    const { validPayload } = await createContext({ agentType: "conversation" })

    expectResponse(await subject(validPayload), 422)
    await expectNothingCreated()
  })
})
