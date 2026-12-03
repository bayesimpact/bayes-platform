import { AgentCsvExtractionRunsRoutes } from "@bayes-platform/api-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import { clearTestDatabase } from "@/common/test/test-database"
import {
  type AllRepositories,
  setupTransactionalTestDatabase,
  teardownTestDatabase,
} from "@/common/test/test-transaction-manager"
import { removeNullish } from "@/common/utils/remove-nullish"
import { ensureRbacCatalog } from "../../../../../test/rbac-test.helpers"
import { expectResponse, type Requester, testRequester } from "../../../../../test/request"
import type { AgentCsvExtractionRunRecord } from "../agent-csv-extraction-run-record.entity"
import { agentCsvExtractionRunRecordFactory } from "../agent-csv-extraction-run-record.factory"
import { AgentCsvExtractionRunsModule } from "../agent-csv-extraction-runs.module"
import { createCsvExtractionRun, createCsvExtractionRunContext } from "./csv-extraction-run.helpers"
import {
  applyCsvExtractionRunOverrides,
  buildMockBatchService,
  buildMockFileStorageService,
} from "./setup"

describe("AgentCsvExtractionRuns - getRecords", () => {
  let app: INestApplication<App>
  let request: Requester
  let setup: Awaited<ReturnType<typeof setupTransactionalTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
  let agentId: string
  let agentCsvExtractionRunId: string
  let accessToken: string | undefined = "token"
  let authSubject = "oidc|123"

  const mockBatchService = buildMockBatchService()
  const mockFileStorageService = buildMockFileStorageService()

  beforeAll(async () => {
    setup = await setupTransactionalTestDatabase({
      additionalImports: [AgentCsvExtractionRunsModule],
      applyOverrides: (moduleBuilder) =>
        applyCsvExtractionRunOverrides(moduleBuilder, () => authSubject, {
          batchService: mockBatchService,
          fileStorageService: mockFileStorageService,
        }),
    })
    repositories = setup.getAllRepositories()
    await ensureRbacCatalog(setup.module)
    app = setup.module.createNestApplication()
    await app.init()
    request = testRequester(app)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    jest.clearAllMocks()
    accessToken = "token"
    authSubject = "oidc|123"
  })

  afterAll(async () => {
    await teardownTestDatabase(setup)
    await app.close()
  })

  /** What a record holds beyond its row index: by default, its name in the file. */
  type RecordFields = Partial<
    Pick<AgentCsvExtractionRunRecord, "inputData" | "agentRawOutput" | "status" | "errorDetails">
  >

  const createContext = async ({
    recordCount = 0,
    records = [],
  }: {
    recordCount?: number
    records?: RecordFields[]
  } = {}) => {
    const context = await createCsvExtractionRunContext({ repositories, authSubject })
    const run = await createCsvExtractionRun({ repositories, context, status: "completed" })
    const fieldsOfRows: RecordFields[] = [
      ...records,
      ...Array.from({ length: recordCount }, (_, offset) => ({
        inputData: { name: `Row ${records.length + offset}` },
      })),
    ]

    for (const [rowIndex, fields] of fieldsOfRows.entries()) {
      const record = agentCsvExtractionRunRecordFactory
        .transient({
          organization: context.organization,
          project: context.project,
          agentCsvExtractionRun: run,
        })
        .build({ rowIndex, ...fields })
      await repositories.agentCsvExtractionRunRecordRepository.save(record)
    }

    organizationId = context.organization.id
    projectId = context.project.id
    agentId = context.agent.id
    agentCsvExtractionRunId = run.id
    authSubject = context.user.authSubject!
  }

  const subject = async (query?: Record<string, string>) =>
    request({
      route: AgentCsvExtractionRunsRoutes.playground.getRecords,
      pathParams: removeNullish({ organizationId, projectId, agentId, agentCsvExtractionRunId }),
      token: accessToken,
      query,
    })

  it("returns paginated records ordered by rowIndex", async () => {
    await createContext({ recordCount: 3 })

    const response = await subject()

    expectResponse(response, 200)
    expect(response.body.data.total).toBe(3)
    expect(response.body.data.page).toBe(0)
    expect(response.body.data.limit).toBe(10)
    expect(response.body.data.records.map((record) => record.rowIndex)).toEqual([0, 1, 2])
  })

  it("honours the page and limit query params", async () => {
    await createContext({ recordCount: 3 })

    const response = await subject({ page: "1", limit: "2" })

    expectResponse(response, 200)
    expect(response.body.data.total).toBe(3)
    expect(response.body.data.page).toBe(1)
    expect(response.body.data.limit).toBe(2)
    expect(response.body.data.records).toHaveLength(1)
    expect(response.body.data.records[0]?.rowIndex).toBe(2)
  })

  it("returns an empty page when the run has no records", async () => {
    await createContext({ recordCount: 0 })

    const response = await subject()

    expectResponse(response, 200)
    expect(response.body.data.total).toBe(0)
    expect(response.body.data.records).toEqual([])
  })

  describe("with column filters", () => {
    const records: RecordFields[] = [
      {
        inputData: { city: "Lyon", name: "Ada" },
        agentRawOutput: { amount: "120" },
        status: "success",
      },
      {
        inputData: { city: "Paris", name: "Grace" },
        agentRawOutput: { amount: "80" },
        status: "error",
        errorDetails: "The model timed out",
      },
      {
        inputData: { city: "lyon-sud", name: "Linus" },
        agentRawOutput: { amount: "100%" },
        status: "success",
      },
    ]
    const filtered = (columnFilters: Record<string, string>) =>
      subject({ columnFilters: JSON.stringify(columnFilters) })
    const rowsOf = (response: Awaited<ReturnType<typeof subject>>) =>
      response.body.data.records.map((record) => record.rowIndex)

    it("keeps the records whose column of the file holds the text, whatever its case", async () => {
      await createContext({ records })

      const response = await filtered({ input_city: "LYON" })

      expectResponse(response, 200)
      expect(rowsOf(response)).toEqual([0, 2])
      // The total counts what the filters keep, for the pages.
      expect(response.body.data.total).toBe(2)
    })

    it("narrows by what the agent returned, the status and the error, all together", async () => {
      await createContext({ records })

      expect(rowsOf(await filtered({ agent_amount: "0" }))).toEqual([0, 1, 2])
      expect(rowsOf(await filtered({ status: "ERR" }))).toEqual([1])
      expect(rowsOf(await filtered({ errorDetails: "timed" }))).toEqual([1])
      expect(rowsOf(await filtered({ input_city: "lyon", agent_amount: "120" }))).toEqual([0])
    })

    it("takes a % or a _ of the text as itself, and ignores an empty text", async () => {
      await createContext({ records })

      expect(rowsOf(await filtered({ agent_amount: "%" }))).toEqual([2])
      expect(rowsOf(await filtered({ input_name: "_" }))).toEqual([])
      expect(rowsOf(await filtered({ input_city: "" }))).toEqual([0, 1, 2])
    })

    it("ignores a column it does not know, and one whose name could reach the SQL", async () => {
      await createContext({ records })

      expect(rowsOf(await filtered({ rowNumber: "1" }))).toEqual([0, 1, 2])
      expect(rowsOf(await filtered({ "input_city' OR '1'='1": "x" }))).toEqual([0, 1, 2])
    })

    it("refuses filters that are no JSON object of texts", async () => {
      await createContext({ records })

      expectResponse(
        await subject({ columnFilters: "city=lyon" }),
        400,
        "columnFilters is not JSON",
      )
      expectResponse(
        await subject({ columnFilters: JSON.stringify({ input_city: 1 }) }),
        400,
        "columnFilters maps columns to texts",
      )
      expectResponse(await subject({ columnFilters: "[]" }), 400)
    })
  })

  it("returns 404 for a non-existent run", async () => {
    await createContext()
    agentCsvExtractionRunId = "00000000-0000-0000-0000-000000000000"

    expectResponse(await subject(), 404)
  })
})
