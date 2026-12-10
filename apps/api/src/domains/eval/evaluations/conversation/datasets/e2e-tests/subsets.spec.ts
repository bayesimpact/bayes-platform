import { randomUUID } from "node:crypto"
import { EvalConversationDatasetsRoutes } from "@bayes-platform/eval-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import { bindExpectActivityCreated } from "@/common/test/activity-test.helpers"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { evaluationConversationDatasetFactory } from "@/domains/evaluations/conversation/datasets/evaluation-conversation-dataset.factory"
import { evaluationConversationDatasetRecordFactory } from "@/domains/evaluations/conversation/datasets/records/evaluation-conversation-dataset-record.factory"
import { evaluationConversationDatasetSubsetFactory } from "@/domains/evaluations/conversation/datasets/subsets/evaluation-conversation-dataset-subset.factory"
import { evaluationConversationRunSeriesFactory } from "@/domains/evaluations/conversation/run-series/evaluation-conversation-run-series.factory"
import { evaluationConversationRunFactory } from "@/domains/evaluations/conversation/runs/evaluation-conversation-run.factory"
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

describe("Evaluation conversation datasets - subsets", () => {
  let app: INestApplication<App>
  let request: SchemaRequester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let expectActivityCreated: ReturnType<typeof bindExpectActivityCreated>

  let organizationId: string
  let projectId: string
  let datasetId: string
  let authSubject = `oidc|${randomUUID()}`

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [EvalModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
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

  /**
   * A dataset with two subsets, Pricing with two records and Support with one, and one record of
   * the dataset alone; a run of the whole dataset, and a run of Pricing.
   */
  const createContext = async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        user: { authSubject },
        projectMembership: OWNER_EVALUATOR_PROJECT_MEMBERSHIP,
        agent: { type: "conversation" },
      },
    )
    const dataset = await repositories.evaluationConversationDatasetRepository.save(
      evaluationConversationDatasetFactory
        .transient({ organization, project })
        .build({ name: "Product questions" }),
    )
    const [pricing, support] =
      await repositories.evaluationConversationDatasetSubsetRepository.save(
        [
          { name: "Pricing", createdAt: new Date("2026-11-01T09:00:00Z") },
          { name: "Support", createdAt: new Date("2026-11-01T09:01:00Z") },
        ].map((fields) =>
          evaluationConversationDatasetSubsetFactory
            .transient({ organization, project, evaluationConversationDataset: dataset })
            .build(fields),
        ),
      )
    if (!pricing || !support) throw new Error("The subsets were not saved")
    const records = await repositories.evaluationConversationDatasetRecordRepository.save(
      [
        { input: "How much is the plan?", subsetId: pricing.id, minute: 0 },
        { input: "Is there a discount?", subsetId: pricing.id, minute: 1 },
        { input: "How do I reset my password?", subsetId: support.id, minute: 2 },
        { input: "What is the product?", subsetId: null, minute: 3 },
      ].map(({ input, subsetId, minute }) =>
        evaluationConversationDatasetRecordFactory
          .transient({ organization, project, evaluationConversationDataset: dataset })
          .build({
            input,
            evaluationConversationDatasetSubsetId: subsetId,
            createdAt: new Date(`2026-11-01T10:0${minute}:00Z`),
          }),
      ),
    )
    const runOf = (subsetId: string | null) =>
      evaluationConversationRunFactory
        .transient({
          organization,
          project,
          agent,
          agentSettings,
          evaluationConversationDataset: dataset,
        })
        .build({ evaluationConversationDatasetSubsetId: subsetId, status: "completed" })
    const [wholeRun, pricingRun] = await repositories.evaluationConversationRunRepository.save([
      runOf(null),
      runOf(pricing.id),
    ])
    organizationId = organization.id
    projectId = project.id
    datasetId = dataset.id
    return {
      organization,
      project,
      agent,
      agentSettings,
      dataset,
      pricing,
      support,
      records,
      wholeRun,
      pricingRun,
    }
  }

  const recordsOfDataset = (id: string) =>
    repositories.evaluationConversationDatasetRecordRepository.find({
      where: { evaluationConversationDatasetId: id },
      order: { createdAt: "ASC" },
    })

  describe("getAll", () => {
    it("lists each dataset's subsets, oldest first, with their records", async () => {
      const { pricing, support } = await createContext()

      const response = await request({
        route: EvalConversationDatasetsRoutes.getAll,
        pathParams: { organizationId, projectId },
        token: "token",
      })

      expectSchemaResponse(EvalConversationDatasetsRoutes.getAll, response, 200)
      expect(response.body.data).toEqual([
        expect.objectContaining({
          id: datasetId,
          recordCount: 4,
          subsets: [
            { id: pricing.id, name: "Pricing", recordCount: 2 },
            { id: support.id, name: "Support", recordCount: 1 },
          ],
        }),
      ])
    })
  })

  describe("getRecords", () => {
    it("gives each record its subset", async () => {
      const { pricing, support } = await createContext()

      const response = await request({
        route: EvalConversationDatasetsRoutes.getRecords,
        pathParams: { organizationId, projectId, datasetId },
        query: { page: "0", limit: "100" },
        token: "token",
      })

      expectSchemaResponse(EvalConversationDatasetsRoutes.getRecords, response, 200)
      expect(
        response.body.data.records.map((record: { subsetId: string | null }) => record.subsetId),
      ).toEqual([pricing.id, pricing.id, support.id, null])
    })
  })

  describe("createSubset", () => {
    it("creates an empty subset with a trimmed name, and records the activity", async () => {
      await createContext()

      const response = await request({
        route: EvalConversationDatasetsRoutes.createSubset,
        pathParams: { organizationId, projectId, datasetId },
        body: { payload: { name: "  Billing  " } },
        token: "token",
      })

      expectSchemaResponse(EvalConversationDatasetsRoutes.createSubset, response, 201)
      expect(response.body.data).toMatchObject({ name: "Billing", recordCount: 0 })
      expect(
        await repositories.evaluationConversationDatasetSubsetRepository.countBy({
          evaluationConversationDatasetId: datasetId,
        }),
      ).toBe(3)
      await expectActivityCreated("evaluationConversationDataset.createSubset", {
        organizationId,
        projectId,
      })
    })

    it("answers 400 for a name too short", async () => {
      await createContext()

      const response = await request({
        route: EvalConversationDatasetsRoutes.createSubset,
        pathParams: { organizationId, projectId, datasetId },
        body: { payload: { name: "ab" } },
        token: "token",
      })

      expectResponse(response, 400)
    })

    it("answers 409 for a name another subset of the dataset has, whatever its case", async () => {
      await createContext()

      const response = await request({
        route: EvalConversationDatasetsRoutes.createSubset,
        pathParams: { organizationId, projectId, datasetId },
        body: { payload: { name: " pricing " } },
        token: "token",
      })

      expectResponse(response, 409, "A subset of this dataset is already named pricing")
      expect(
        await repositories.evaluationConversationDatasetSubsetRepository.countBy({
          evaluationConversationDatasetId: datasetId,
        }),
      ).toBe(2)
    })
  })

  describe("renameSubset", () => {
    it("renames the subset and gives back its records count", async () => {
      const { pricing } = await createContext()

      const response = await request({
        route: EvalConversationDatasetsRoutes.renameSubset,
        pathParams: { organizationId, projectId, datasetId, subsetId: pricing.id },
        body: { payload: { name: "Plans and prices" } },
        token: "token",
      })

      expectSchemaResponse(EvalConversationDatasetsRoutes.renameSubset, response, 200)
      expect(response.body.data).toEqual({
        id: pricing.id,
        name: "Plans and prices",
        recordCount: 2,
      })
    })

    it("answers 409 for the name of another subset of the dataset", async () => {
      const { pricing } = await createContext()

      const response = await request({
        route: EvalConversationDatasetsRoutes.renameSubset,
        pathParams: { organizationId, projectId, datasetId, subsetId: pricing.id },
        body: { payload: { name: "SUPPORT" } },
        token: "token",
      })

      expectResponse(response, 409, "A subset of this dataset is already named SUPPORT")
    })

    it("lets a subset keep its name with another case", async () => {
      const { pricing } = await createContext()

      const response = await request({
        route: EvalConversationDatasetsRoutes.renameSubset,
        pathParams: { organizationId, projectId, datasetId, subsetId: pricing.id },
        body: { payload: { name: "PRICING" } },
        token: "token",
      })

      expectSchemaResponse(EvalConversationDatasetsRoutes.renameSubset, response, 200)
      expect(response.body.data).toMatchObject({ name: "PRICING" })
    })
  })

  describe("deleteSubset", () => {
    const deleteSubset = (subsetId: string, query: Record<string, string>) =>
      request({
        route: EvalConversationDatasetsRoutes.deleteSubset,
        pathParams: { organizationId, projectId, datasetId, subsetId },
        query,
        token: "token",
      })
    const subsetIdsOfDataset = async () =>
      (await recordsOfDataset(datasetId)).map(
        (record) => record.evaluationConversationDatasetSubsetId,
      )
    const runIdsOfDataset = async () =>
      (
        await repositories.evaluationConversationRunRepository.find({
          where: { evaluationConversationDatasetId: datasetId },
        })
      ).map((run) => run.id)

    it("deletes the subset with its records and its runs, and keeps the rest", async () => {
      const { pricing, support, wholeRun, pricingRun } = await createContext()

      const response = await deleteSubset(pricing.id, { records: "delete" })

      expectSchemaResponse(EvalConversationDatasetsRoutes.deleteSubset, response, 200)
      const subsets = await repositories.evaluationConversationDatasetSubsetRepository.find({
        where: { evaluationConversationDatasetId: datasetId },
      })
      expect(subsets.map((subset) => subset.id)).toEqual([support.id])
      expect((await recordsOfDataset(datasetId)).map((record) => record.input)).toEqual([
        "How do I reset my password?",
        "What is the product?",
      ])
      const runs = await repositories.evaluationConversationRunRepository.find({
        where: { evaluationConversationDatasetId: datasetId },
      })
      expect(runs.map((run) => run.id)).toEqual([wholeRun?.id])
      expect(runs.map((run) => run.id)).not.toContain(pricingRun?.id)
      await expectActivityCreated("evaluationConversationDataset.deleteSubset", {
        organizationId,
        projectId,
      })
    })

    it("deletes the series that asked the subset with their runs, and keeps the others", async () => {
      const context = await createContext()
      /** A series of two completed runs, of the subset given or of the whole dataset. */
      const saveSeriesOf = async (subsetId: string | null) => {
        const series = await repositories.evaluationConversationRunSeriesRepository.save(
          evaluationConversationRunSeriesFactory
            .transient({
              organization: context.organization,
              project: context.project,
              agent: context.agent,
              agentSettings: context.agentSettings,
              evaluationConversationDataset: context.dataset,
            })
            .build({ evaluationConversationDatasetSubsetId: subsetId, repetitions: 2 }),
        )
        const runs = await repositories.evaluationConversationRunRepository.save(
          [1, 2].map((seriesPosition) =>
            evaluationConversationRunFactory
              .transient({
                organization: context.organization,
                project: context.project,
                agent: context.agent,
                agentSettings: context.agentSettings,
                evaluationConversationDataset: context.dataset,
              })
              .build({
                evaluationConversationDatasetSubsetId: subsetId,
                status: "completed",
                seriesId: series.id,
                seriesPosition,
              }),
          ),
        )
        return { series, runs }
      }
      const pricingSeries = await saveSeriesOf(context.pricing.id)
      const wholeSeries = await saveSeriesOf(null)

      expectResponse(await deleteSubset(context.pricing.id, { records: "unassign" }), 200)

      const remainingSeries = await repositories.evaluationConversationRunSeriesRepository.find()
      expect(remainingSeries.map((series) => series.id)).toEqual([wholeSeries.series.id])
      const remainingRunIds = await runIdsOfDataset()
      expect(remainingRunIds).toHaveLength(3)
      expect(remainingRunIds).toEqual(
        expect.arrayContaining([context.wholeRun!.id, ...wholeSeries.runs.map((run) => run.id)]),
      )
      for (const run of pricingSeries.runs) expect(remainingRunIds).not.toContain(run.id)
    })

    it("keeps the subset's records in the dataset, out of any subset, and deletes its runs", async () => {
      const { pricing, support, wholeRun } = await createContext()

      expectResponse(await deleteSubset(pricing.id, { records: "unassign" }), 200)

      expect(await subsetIdsOfDataset()).toEqual([null, null, support.id, null])
      expect(await runIdsOfDataset()).toEqual([wholeRun?.id])
      expect(
        await repositories.evaluationConversationDatasetSubsetRepository.countBy({
          id: pricing.id,
        }),
      ).toBe(0)
    })

    it("moves the subset's records to another subset of the dataset", async () => {
      const { pricing, support, wholeRun } = await createContext()

      const response = await deleteSubset(pricing.id, {
        records: "move",
        moveToSubsetId: support.id,
      })

      expectResponse(response, 200)
      expect(await subsetIdsOfDataset()).toEqual([support.id, support.id, support.id, null])
      expect(await runIdsOfDataset()).toEqual([wholeRun?.id])
    })

    it("refuses to move the records to a subset of another dataset, and deletes nothing", async () => {
      const { organization, project, pricing } = await createContext()
      const otherDataset = await repositories.evaluationConversationDatasetRepository.save(
        evaluationConversationDatasetFactory.transient({ organization, project }).build(),
      )
      const otherSubset = await repositories.evaluationConversationDatasetSubsetRepository.save(
        evaluationConversationDatasetSubsetFactory
          .transient({ organization, project, evaluationConversationDataset: otherDataset })
          .build(),
      )
      const before = await subsetIdsOfDataset()

      const response = await deleteSubset(pricing.id, {
        records: "move",
        moveToSubsetId: otherSubset.id,
      })

      expectResponse(response, 404)
      expect(await subsetIdsOfDataset()).toEqual(before)
      expect(await runIdsOfDataset()).toHaveLength(2)
    })

    it("refuses to move the records to the subset deleted", async () => {
      const { pricing } = await createContext()

      const response = await deleteSubset(pricing.id, {
        records: "move",
        moveToSubsetId: pricing.id,
      })

      expectResponse(response, 422)
      expect(await runIdsOfDataset()).toHaveLength(2)
    })

    it("requires a subset to move to with records=move, and only then", async () => {
      const { pricing, support } = await createContext()

      expectResponse(await deleteSubset(pricing.id, { records: "move" }), 400)
      expectResponse(
        await deleteSubset(pricing.id, { records: "delete", moveToSubsetId: support.id }),
        400,
      )
      expectResponse(await deleteSubset(pricing.id, {}), 400)
    })
  })

  describe("records in a subset", () => {
    it("adds a record to a subset", async () => {
      const { support } = await createContext()

      const response = await request({
        route: EvalConversationDatasetsRoutes.createRecord,
        pathParams: { organizationId, projectId, datasetId },
        body: {
          payload: {
            input: "Where is my invoice?",
            expectedOutput: "In Billing.",
            subsetId: support.id,
          },
        },
        token: "token",
      })

      expectResponse(response, 201)
      const added = (await recordsOfDataset(datasetId)).find(
        (record) => record.input === "Where is my invoice?",
      )
      expect(added?.evaluationConversationDatasetSubsetId).toBe(support.id)
    })

    it("adds several records to a subset at once", async () => {
      const { support } = await createContext()

      const response = await request({
        route: EvalConversationDatasetsRoutes.createRecords,
        pathParams: { organizationId, projectId, datasetId },
        body: {
          payload: {
            records: [
              { input: "First question", expectedOutput: "First answer" },
              { input: "Second question", expectedOutput: "Second answer" },
            ],
            subsetId: support.id,
          },
        },
        token: "token",
      })

      expectResponse(response, 201)
      expect(
        await repositories.evaluationConversationDatasetRecordRepository.countBy({
          evaluationConversationDatasetSubsetId: support.id,
        }),
      ).toBe(3)
    })

    it("answers 404 for a subset of another dataset and adds nothing", async () => {
      const { organization, project } = await createContext()
      const otherDataset = await repositories.evaluationConversationDatasetRepository.save(
        evaluationConversationDatasetFactory.transient({ organization, project }).build(),
      )
      const otherSubset = await repositories.evaluationConversationDatasetSubsetRepository.save(
        evaluationConversationDatasetSubsetFactory
          .transient({ organization, project, evaluationConversationDataset: otherDataset })
          .build(),
      )

      const response = await request({
        route: EvalConversationDatasetsRoutes.createRecord,
        pathParams: { organizationId, projectId, datasetId },
        body: {
          payload: { input: "A question", expectedOutput: "An answer", subsetId: otherSubset.id },
        },
        token: "token",
      })

      expectResponse(response, 404)
      expect(await recordsOfDataset(datasetId)).toHaveLength(4)
    })

    it("moves a record to another subset, out of any subset, or leaves it where it is", async () => {
      const { pricing, support, records } = await createContext()
      const record = records[0]
      if (!record) throw new Error("No record")
      const update = (subsetId?: string | null) =>
        request({
          route: EvalConversationDatasetsRoutes.updateRecord,
          pathParams: { organizationId, projectId, datasetId, recordId: record.id },
          body: {
            payload: {
              input: record.input,
              expectedOutput: record.expectedOutput,
              ...(subsetId === undefined ? {} : { subsetId }),
            },
          },
          token: "token",
        })
      const subsetOfRecord = async () =>
        (
          await repositories.evaluationConversationDatasetRecordRepository.findOneByOrFail({
            id: record.id,
          })
        ).evaluationConversationDatasetSubsetId

      expect(record.evaluationConversationDatasetSubsetId).toBe(pricing.id)
      expectResponse(await update(support.id), 200)
      expect(await subsetOfRecord()).toBe(support.id)
      expectResponse(await update(), 200)
      expect(await subsetOfRecord()).toBe(support.id)
      expectResponse(await update(null), 200)
      expect(await subsetOfRecord()).toBeNull()
    })
  })

  describe("moveRecords", () => {
    const moveRecords = (recordIds: string[], subsetId: string | null) =>
      request({
        route: EvalConversationDatasetsRoutes.moveRecords,
        pathParams: { organizationId, projectId, datasetId },
        body: { payload: { recordIds, subsetId } },
        token: "token",
      })
    const subsetIdsOfDataset = async () =>
      (await recordsOfDataset(datasetId)).map(
        (record) => record.evaluationConversationDatasetSubsetId,
      )

    it("moves records to a subset, wherever they were, and records the activity", async () => {
      const { pricing, support, records } = await createContext()
      const [first, , third, fourth] = records
      if (!first || !third || !fourth) throw new Error("No records")

      const response = await moveRecords([first.id, third.id, fourth.id], support.id)

      expectSchemaResponse(EvalConversationDatasetsRoutes.moveRecords, response, 200)
      expect(await subsetIdsOfDataset()).toEqual([support.id, pricing.id, support.id, support.id])
      await expectActivityCreated("evaluationConversationDataset.moveRecords", {
        organizationId,
        projectId,
      })
    })

    it("takes records out of their subset, and they stay in the dataset", async () => {
      const { support, records } = await createContext()
      const [first, second] = records
      if (!first || !second) throw new Error("No records")

      expectResponse(await moveRecords([first.id, second.id, first.id], null), 200)

      expect(await subsetIdsOfDataset()).toEqual([null, null, support.id, null])
    })

    it("moves nothing when one record is not a record of the dataset", async () => {
      const { organization, project, support, records } = await createContext()
      const otherDataset = await repositories.evaluationConversationDatasetRepository.save(
        evaluationConversationDatasetFactory.transient({ organization, project }).build(),
      )
      const otherRecord = await repositories.evaluationConversationDatasetRecordRepository.save(
        evaluationConversationDatasetRecordFactory
          .transient({ organization, project, evaluationConversationDataset: otherDataset })
          .build(),
      )
      const before = await subsetIdsOfDataset()

      const response = await moveRecords(
        [...records.map((record) => record.id), otherRecord.id],
        support.id,
      )

      expectResponse(response, 404)
      expect(await subsetIdsOfDataset()).toEqual(before)
    })

    it("refuses a subset of another dataset, and moves nothing", async () => {
      const { organization, project, records } = await createContext()
      const otherDataset = await repositories.evaluationConversationDatasetRepository.save(
        evaluationConversationDatasetFactory.transient({ organization, project }).build(),
      )
      const otherSubset = await repositories.evaluationConversationDatasetSubsetRepository.save(
        evaluationConversationDatasetSubsetFactory
          .transient({ organization, project, evaluationConversationDataset: otherDataset })
          .build(),
      )
      const before = await subsetIdsOfDataset()

      const response = await moveRecords(
        records.map((record) => record.id),
        otherSubset.id,
      )

      expectResponse(response, 404)
      expect(await subsetIdsOfDataset()).toEqual(before)
    })

    it("refuses an empty list of records", async () => {
      const { support } = await createContext()

      expectResponse(await moveRecords([], support.id), 400)
    })
  })

  describe("duplicateOne", () => {
    it("copies the subsets, each with the copies of its records", async () => {
      await createContext()

      const response = await request({
        route: EvalConversationDatasetsRoutes.duplicateOne,
        pathParams: { organizationId, projectId, datasetId },
        body: { payload: { name: "Product questions (copy)" } },
        token: "token",
      })

      expectSchemaResponse(EvalConversationDatasetsRoutes.duplicateOne, response, 201)
      const copyId: string = response.body.data.id
      expect(response.body.data.subsets).toEqual([
        { id: expect.any(String), name: "Pricing", recordCount: 2 },
        { id: expect.any(String), name: "Support", recordCount: 1 },
      ])
      const copiedSubsetIds = response.body.data.subsets.map((subset: { id: string }) => subset.id)
      const copiedRecords = await recordsOfDataset(copyId)
      expect(
        copiedRecords.map((record) => [record.input, record.evaluationConversationDatasetSubsetId]),
      ).toEqual([
        ["How much is the plan?", copiedSubsetIds[0]],
        ["Is there a discount?", copiedSubsetIds[0]],
        ["How do I reset my password?", copiedSubsetIds[1]],
        ["What is the product?", null],
      ])
    })

    it("lists a subset created in the copy after the copied ones", async () => {
      await createContext()
      const duplicated = await request({
        route: EvalConversationDatasetsRoutes.duplicateOne,
        pathParams: { organizationId, projectId, datasetId },
        body: { payload: { name: "Product questions (copy)" } },
        token: "token",
      })
      const copyId: string = duplicated.body.data.id

      await request({
        route: EvalConversationDatasetsRoutes.createSubset,
        pathParams: { organizationId, projectId, datasetId: copyId },
        body: { payload: { name: "Billing" } },
        token: "token",
      })

      const response = await request({
        route: EvalConversationDatasetsRoutes.getAll,
        pathParams: { organizationId, projectId },
        token: "token",
      })
      const copy = response.body.data.find((dataset: { id: string }) => dataset.id === copyId)
      expect(copy?.subsets.map((subset) => subset.name)).toEqual(["Pricing", "Support", "Billing"])
    })
  })
})
