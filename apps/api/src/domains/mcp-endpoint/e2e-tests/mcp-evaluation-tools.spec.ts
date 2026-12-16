import { randomUUID } from "node:crypto"
import {
  AgentModel,
  EVALUATION_CONVERSATION_DATASET_RECORD_MAX_LENGTH,
  type OAuthGrantablePermission,
} from "@bayes-platform/api-contracts"
import { afterAll } from "@jest/globals"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import { bindExpectActivityCreated } from "@/common/test/activity-test.helpers"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { configureGlobalPrefix } from "@/config/api-prefix"
import { Agent } from "@/domains/agents/agent.entity"
import { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"
import { EvaluationConversationDataset } from "@/domains/evaluations/conversation/datasets/evaluation-conversation-dataset.entity"
import { EvaluationConversationDatasetRecord } from "@/domains/evaluations/conversation/datasets/records/evaluation-conversation-dataset-record.entity"
import { EvaluationJudgeInstruction } from "@/domains/evaluations/conversation/judge-instructions/evaluation-judge-instruction.entity"
import { evaluationJudgeInstructionFactory } from "@/domains/evaluations/conversation/judge-instructions/evaluation-judge-instruction.factory"
import { createDatasetWithRecords } from "@/domains/evaluations/conversation/runs/e2e-tests/conversation-dataset.helpers"
import { EvaluationConversationRun } from "@/domains/evaluations/conversation/runs/evaluation-conversation-run.entity"
import { EVALUATION_CONVERSATION_RUN_BATCH_SERVICE } from "@/domains/evaluations/conversation/runs/evaluation-conversation-run-batch.interface"
import { obtainTokens, resetRateLimits } from "@/domains/oauth/e2e-tests/oauth-test.helpers"
import {
  createOrganizationWithAgent,
  createOrganizationWithProject,
} from "@/domains/organizations/organization.factory"
import { listenOnLoopback, setupUserGuardForTesting } from "../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../test/rbac-test.helpers"
import { AGENT_NOT_READABLE_ERROR } from "../mcp-agent-tools.service"
import { McpEndpointModule } from "../mcp-endpoint.module"
import {
  DATASET_NOT_FOUND_ERROR,
  EMPTY_SUBSET_ERROR,
  EVALUATED_AGENT_NOT_FOUND_ERROR,
  EVALUATED_VERSION_IS_DRAFT_ERROR,
  EVALUATION_PROJECT_NOT_FOUND_ERROR,
  JUDGE_INSTRUCTION_NOT_FOUND_ERROR,
  RUN_NOT_FOUND_ERROR,
  SUBSET_NOT_FOUND_ERROR,
} from "../mcp-evaluation-tools.service"

const ALL_PERMISSIONS: OAuthGrantablePermission[] = [
  "project.read",
  "agent.create",
  "agent.settings.draft.update",
  "evaluation.conversation.dataset.update",
  "evaluation.conversation.run.create",
]

const RECORDS = [
  {
    input: "How do I reset my password?",
    expectedOutput: "From the sign-in page, Forgot password.",
  },
  { input: "Can I change my plan?", expectedOutput: "Yes, from the Billing settings." },
]

describe("MCP endpoint - evaluation tools", () => {
  let app: INestApplication<App>
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let baseUrl: string
  let endpointUrl: URL
  let authSubject = "oidc|123"
  let expectActivityCreated: ReturnType<typeof bindExpectActivityCreated>
  const mockEnqueueExecuteRun = jest.fn().mockResolvedValue(undefined)

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [McpEndpointModule],
      applyOverrides: (moduleBuilder) =>
        setupUserGuardForTesting(moduleBuilder, () => authSubject)
          .overrideProvider(EVALUATION_CONVERSATION_RUN_BATCH_SERVICE)
          .useValue({
            enqueueExecuteRun: mockEnqueueExecuteRun,
            enqueueRunRecords: jest.fn().mockResolvedValue(undefined),
          }),
    })
    repositories = setup.getAllRepositories()
    expectActivityCreated = bindExpectActivityCreated(repositories.activityRepository)
    await ensureRbacCatalog(setup.module)
    app = setup.module.createNestApplication()
    configureGlobalPrefix(app)
    baseUrl = await listenOnLoopback(app)
    endpointUrl = new URL(`${baseUrl}/api/mcp`)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    resetRateLimits(app)
    mockEnqueueExecuteRun.mockClear()
    authSubject = "oidc|123"
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createContext = async () => {
    const { user, organization, project } = await createOrganizationWithProject(repositories, {
      organizationMembership: { roleKeys: ["org_owner"] },
      projectMembership: { roleKeys: ["project_owner", "project_evaluator"] },
    })
    authSubject = user.authSubject!
    return { user, organization, project }
  }

  const connect = async (
    projectIds: string[],
    permissions: OAuthGrantablePermission[] = ALL_PERMISSIONS,
  ) => {
    const { accessToken } = await obtainTokens(baseUrl, { projectIds, permissions })
    const client = new Client({ name: "e2e-test-client", version: "1.0.0" })
    await client.connect(
      new StreamableHTTPClientTransport(endpointUrl, {
        requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
      }),
    )
    return client
  }

  const call = async (client: Client, name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args })
    return {
      isError: result.isError === true,
      // biome-ignore lint/suspicious/noExplicitAny: tool outputs are read field by field in each test
      output: result.structuredContent as any,
      text: (result.content as Array<{ text?: string }>)[0]?.text,
    }
  }

  /** A new agent is a draft: put its first version in production, as the studio's Publish does. */
  const publishFirstVersion = async (agentId: string) => {
    const agent = await setup.getRepository(Agent).findOneByOrFail({ id: agentId })
    await setup.module.get(AgentSettingsService).publish({
      connectScope: { organizationId: agent.organizationId, projectId: agent.projectId },
      agentId,
      revision: 1,
    })
  }

  /** An agent created through the tools and published, then changed into a draft (revision 2). */
  const createAgentWithDraft = async (client: Client, projectId: string) => {
    const created = await call(client, "create_agent", {
      projectId,
      name: "Helpful Assistant",
      instructions: "Answer questions about the product.",
      model: AgentModel.Gemini35FlashLite,
    })
    const agentId: string = created.output.agent.id
    await publishFirstVersion(agentId)
    await call(client, "update_agent", {
      agentId,
      instructions: "Answer questions about the product, in two sentences at most.",
    })
    return agentId
  }

  describe("get_agent", () => {
    it("returns the published version, the draft and the versions", async () => {
      const { project } = await createContext()
      const client = await connect([project.id])
      const agentId = await createAgentWithDraft(client, project.id)

      const { isError, output } = await call(client, "get_agent", { agentId })

      expect(isError).toBe(false)
      expect(output.agent).toMatchObject({
        id: agentId,
        name: "Helpful Assistant",
        published: true,
        canUpdate: true,
        publishedVersion: {
          revision: 1,
          instructions: "Answer questions about the product.",
          greetingMessage: null,
        },
        draft: {
          revision: 2,
          instructions: "Answer questions about the product, in two sentences at most.",
        },
        revisions: [
          { revision: 2, isDraft: true },
          { revision: 1, isDraft: false },
        ],
      })
      await client.close()
    })

    it("refuses an agent member, who cannot read the agent's settings", async () => {
      const { user, agent } = await createOrganizationWithAgent(repositories, {
        organizationMembership: { roleKeys: ["org_member"] },
        projectMembership: { roleKeys: ["project_member"] },
        agentMembership: { roleKeys: ["agent_member"] },
      })
      authSubject = user.authSubject!
      const client = await connect([agent.projectId])

      const { isError, text, output } = await call(client, "get_agent", { agentId: agent.id })

      expect(isError).toBe(true)
      expect(text).toBe(AGENT_NOT_READABLE_ERROR)
      expect(output).toBeUndefined()
      await client.close()
    })

    it.each([
      {
        case: "a project evaluator who only uses the agent",
        project: ["project_member", "project_evaluator"],
        agent: "agent_member",
      },
      {
        case: "an agent owner who is only a member of the project",
        project: ["project_member"],
        agent: "agent_owner",
      },
    ] as const)("returns the instructions to $case", async (roles) => {
      const { user, agent } = await createOrganizationWithAgent(repositories, {
        organizationMembership: { roleKeys: ["org_member"] },
        projectMembership: { roleKeys: [...roles.project] },
        agentMembership: { roleKeys: [roles.agent] },
      })
      authSubject = user.authSubject!
      const client = await connect([agent.projectId])

      const { isError, output } = await call(client, "get_agent", { agentId: agent.id })

      expect(isError).toBe(false)
      expect(output.agent).toMatchObject({
        id: agent.id,
        publishedVersion: { instructions: expect.any(String) },
      })
      await client.close()
    })

    it("refuses an agent of a project outside the grant", async () => {
      const { project } = await createContext()
      const { agent } = await createOrganizationWithAgent(repositories)
      const client = await connect([project.id])

      const { isError, text } = await call(client, "get_agent", { agentId: agent.id })

      expect(isError).toBe(true)
      expect(text).toBe(AGENT_NOT_READABLE_ERROR)
      await client.close()
    })
  })

  describe("datasets", () => {
    it("creates a dataset, fills it and reads it back", async () => {
      const { project, user } = await createContext()
      const client = await connect([project.id])

      const created = await call(client, "create_evaluation_dataset", {
        projectId: project.id,
        name: "Support questions",
      })
      const datasetId: string = created.output.dataset.id
      const filled = await call(client, "add_dataset_records", {
        projectId: project.id,
        datasetId,
        records: RECORDS,
      })
      const listed = await call(client, "list_evaluation_datasets", { projectId: project.id })
      const read = await call(client, "list_dataset_records", {
        projectId: project.id,
        datasetId,
      })

      expect(created.output.dataset).toMatchObject({ name: "Support questions", recordCount: 0 })
      expect(filled.output.dataset).toMatchObject({ id: datasetId, recordCount: 2 })
      expect(listed.output.datasets).toEqual([
        expect.objectContaining({ id: datasetId, recordCount: 2 }),
      ])
      expect(read.output).toMatchObject({ total: 2, page: 0, limit: 50 })
      // Records added together share their creation date, so their order is not part of the contract.
      expect(read.output.items).toEqual(
        // A client's records wait for a person's review, and say where they come from.
        expect.arrayContaining(
          RECORDS.map((record) =>
            expect.objectContaining({ ...record, status: "draft", origin: "mcp" }),
          ),
        ),
      )
      await expectActivityCreated("evaluationConversationDataset.create", {
        userId: user.id,
        projectId: project.id,
      })
      await expectActivityCreated("evaluationConversationDataset.createRecords", {
        userId: user.id,
        projectId: project.id,
      })
      await client.close()
    })

    it("creates a subset of a dataset, fills it and lists it", async () => {
      const { project, user } = await createContext()
      const client = await connect([project.id])
      const created = await call(client, "create_evaluation_dataset", {
        projectId: project.id,
        name: "Support questions",
      })
      const datasetId: string = created.output.dataset.id
      await call(client, "add_dataset_records", {
        projectId: project.id,
        datasetId,
        records: RECORDS,
      })

      const subset = await call(client, "create_evaluation_dataset_subset", {
        projectId: project.id,
        datasetId,
        name: "Passwords",
      })
      const subsetId: string = subset.output.subset.id
      const filled = await call(client, "add_dataset_records", {
        projectId: project.id,
        datasetId,
        subsetId,
        records: [{ input: "I forgot my password.", expectedOutput: "Use the reset link." }],
      })
      const listed = await call(client, "list_evaluation_datasets", { projectId: project.id })
      const read = await call(client, "list_dataset_records", {
        projectId: project.id,
        datasetId,
      })

      expect(subset.output.subset).toEqual({ id: subsetId, name: "Passwords", recordCount: 0 })
      expect(filled.output.dataset).toMatchObject({
        recordCount: 3,
        subsets: [{ id: subsetId, name: "Passwords", recordCount: 1 }],
      })
      expect(listed.output.datasets).toEqual([
        expect.objectContaining({
          id: datasetId,
          recordCount: 3,
          subsets: [{ id: subsetId, name: "Passwords", recordCount: 1 }],
        }),
      ])
      expect(read.output.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ input: "I forgot my password.", subsetId }),
          ...RECORDS.map((record) => expect.objectContaining({ ...record, subsetId: null })),
        ]),
      )
      await expectActivityCreated("evaluationConversationDataset.createSubset", {
        userId: user.id,
        projectId: project.id,
      })
      await client.close()
    })

    it("answers a subset of another dataset as not found when adding records", async () => {
      const { project } = await createContext()
      const client = await connect([project.id])
      const createDataset = async (name: string) =>
        (await call(client, "create_evaluation_dataset", { projectId: project.id, name })).output
          .dataset.id as string
      const datasetId = await createDataset("Support questions")
      const otherDatasetId = await createDataset("Billing questions")
      const otherSubset = await call(client, "create_evaluation_dataset_subset", {
        projectId: project.id,
        datasetId: otherDatasetId,
        name: "Invoices",
      })

      const result = await call(client, "add_dataset_records", {
        projectId: project.id,
        datasetId,
        subsetId: otherSubset.output.subset.id,
        records: RECORDS,
      })

      expect(result.isError).toBe(true)
      expect(result.text).toBe(SUBSET_NOT_FOUND_ERROR)
      expect(
        await repositories.evaluationConversationDatasetRecordRepository.countBy({
          evaluationConversationDatasetId: datasetId,
        }),
      ).toBe(0)
      await client.close()
    })

    it("refuses a record longer than the maximum", async () => {
      const { project } = await createContext()
      const client = await connect([project.id])
      const created = await call(client, "create_evaluation_dataset", {
        projectId: project.id,
        name: "Support questions",
      })

      const { isError } = await call(client, "add_dataset_records", {
        projectId: project.id,
        datasetId: created.output.dataset.id,
        records: [
          {
            input: "a".repeat(EVALUATION_CONVERSATION_DATASET_RECORD_MAX_LENGTH + 1),
            expectedOutput: "Answer",
          },
        ],
      })

      expect(isError).toBe(true)
      expect(await setup.getRepository(EvaluationConversationDatasetRecord).count()).toBe(0)
      await client.close()
    })

    it("refuses without the dataset grant", async () => {
      const { project } = await createContext()
      const client = await connect(
        [project.id],
        ["project.read", "evaluation.conversation.run.create"],
      )

      const { isError, text } = await call(client, "create_evaluation_dataset", {
        projectId: project.id,
        name: "Support questions",
      })

      expect(isError).toBe(true)
      expect(text).toBe(EVALUATION_PROJECT_NOT_FOUND_ERROR)
      expect(await setup.getRepository(EvaluationConversationDataset).count()).toBe(0)
      await client.close()
    })

    it("refuses a project member, who cannot create datasets, even with the grant", async () => {
      const { user, project } = await createOrganizationWithProject(repositories, {
        organizationMembership: { roleKeys: ["org_member"] },
        projectMembership: { roleKeys: ["project_member"] },
      })
      authSubject = user.authSubject!
      const client = await connect([project.id])

      const { isError, text } = await call(client, "create_evaluation_dataset", {
        projectId: project.id,
        name: "Support questions",
      })

      expect(isError).toBe(true)
      expect(text).toBe(EVALUATION_PROJECT_NOT_FOUND_ERROR)
      await client.close()
    })

    it("refuses a project owner who is not an evaluator, even with the grant", async () => {
      const { user, project } = await createOrganizationWithProject(repositories)
      authSubject = user.authSubject!
      const client = await connect([project.id])

      const { isError, text } = await call(client, "create_evaluation_dataset", {
        projectId: project.id,
        name: "Support questions",
      })

      expect(isError).toBe(true)
      expect(text).toBe(EVALUATION_PROJECT_NOT_FOUND_ERROR)
      await client.close()
    })

    it("duplicates a dataset with its records, leaving its runs with the original", async () => {
      const { project, user } = await createContext()
      const client = await connect([project.id])
      const created = await call(client, "create_evaluation_dataset", {
        projectId: project.id,
        name: "Support questions",
      })
      const datasetId: string = created.output.dataset.id
      await call(client, "add_dataset_records", {
        projectId: project.id,
        datasetId,
        records: RECORDS,
      })
      const agentId = await createAgentWithDraft(client, project.id)
      await call(client, "run_evaluation", { projectId: project.id, agentId, datasetId })

      const duplicated = await call(client, "duplicate_evaluation_dataset", {
        projectId: project.id,
        datasetId,
        name: "Support questions (copy)",
      })
      const copyId: string = duplicated.output.dataset.id
      const copiedRecords = await call(client, "list_dataset_records", {
        projectId: project.id,
        datasetId: copyId,
      })
      const listed = await call(client, "list_evaluation_datasets", { projectId: project.id })

      expect(duplicated.isError).toBe(false)
      expect(duplicated.output.dataset).toMatchObject({
        name: "Support questions (copy)",
        recordCount: RECORDS.length,
      })
      expect(copyId).not.toBe(datasetId)
      // The records added together share their creation date: the service spec checks the order.
      expect(copiedRecords.output.items).toHaveLength(RECORDS.length)
      expect(copiedRecords.output.items).toEqual(
        expect.arrayContaining(RECORDS.map((record) => expect.objectContaining(record))),
      )
      expect(listed.output.datasets).toHaveLength(2)
      expect(
        await setup
          .getRepository(EvaluationConversationRun)
          .countBy({ evaluationConversationDatasetId: copyId }),
      ).toBe(0)
      await expectActivityCreated("evaluationConversationDataset.duplicate", {
        userId: user.id,
        projectId: project.id,
      })
      await client.close()
    })

    it("answers a dataset of another project as not found when duplicating", async () => {
      const { project } = await createContext()
      const other = await createOrganizationWithProject(repositories)
      const { dataset } = await createDatasetWithRecords({
        getRepository: setup.getRepository.bind(setup),
        organization: other.organization,
        project: other.project,
      })
      const client = await connect([project.id])

      const { isError, text } = await call(client, "duplicate_evaluation_dataset", {
        projectId: project.id,
        datasetId: dataset.id,
        name: "Support questions (copy)",
      })

      expect(isError).toBe(true)
      expect(text).toBe(DATASET_NOT_FOUND_ERROR)
      expect(await setup.getRepository(EvaluationConversationDataset).count()).toBe(1)
      await client.close()
    })

    it("refuses to duplicate without the dataset grant", async () => {
      const { organization, project } = await createContext()
      const { dataset } = await createDatasetWithRecords({
        getRepository: setup.getRepository.bind(setup),
        organization,
        project,
      })
      const client = await connect(
        [project.id],
        ["project.read", "evaluation.conversation.run.create"],
      )

      const { isError, text } = await call(client, "duplicate_evaluation_dataset", {
        projectId: project.id,
        datasetId: dataset.id,
        name: "Support questions (copy)",
      })

      expect(isError).toBe(true)
      expect(text).toBe(EVALUATION_PROJECT_NOT_FOUND_ERROR)
      expect(await setup.getRepository(EvaluationConversationDataset).count()).toBe(1)
      await client.close()
    })

    it("answers a dataset of another project as not found", async () => {
      const { project } = await createContext()
      const other = await createOrganizationWithProject(repositories)
      const { dataset } = await createDatasetWithRecords({
        getRepository: setup.getRepository.bind(setup),
        organization: other.organization,
        project: other.project,
      })
      const client = await connect([project.id])

      const { isError, text } = await call(client, "add_dataset_records", {
        projectId: project.id,
        datasetId: dataset.id,
        records: RECORDS,
      })

      expect(isError).toBe(true)
      expect(text).toBe(DATASET_NOT_FOUND_ERROR)
      await client.close()
    })
  })

  describe("runs", () => {
    const createDataset = async (client: Client, projectId: string) => {
      const created = await call(client, "create_evaluation_dataset", {
        projectId,
        name: "Support questions",
      })
      const datasetId: string = created.output.dataset.id
      await call(client, "add_dataset_records", { projectId, datasetId, records: RECORDS })
      return datasetId
    }

    it("evaluates a given published version, then reads the run back", async () => {
      const { project, user } = await createContext()
      const client = await connect([project.id])
      const agentId = await createAgentWithDraft(client, project.id)
      const datasetId = await createDataset(client, project.id)

      const started = await call(client, "run_evaluation", {
        projectId: project.id,
        agentId,
        datasetId,
        agentRevision: 1,
        judgeInstructions: "Penalize answers longer than two sentences.",
      })
      const runId: string = started.output.run.id
      const fetched = await call(client, "get_evaluation_run", { projectId: project.id, runId })
      const listed = await call(client, "list_evaluation_runs", { projectId: project.id, agentId })
      const records = await call(client, "list_evaluation_run_records", {
        projectId: project.id,
        runId,
      })
      const agent = await call(client, "get_agent", { agentId })

      expect(started.isError).toBe(false)
      expect(started.output.run).toMatchObject({
        status: "pending",
        agentId,
        agentRevision: 1,
        agentRevisionIsDraft: false,
        datasetId,
        judgeModel: AgentModel.Gemini35FlashLite,
        judgeInstructions: "Penalize answers longer than two sentences.",
      })
      expect(mockEnqueueExecuteRun).toHaveBeenCalledWith(
        expect.objectContaining({ evaluationConversationRunId: runId, recordLimit: null }),
      )
      expect(fetched.output.run).toMatchObject({ id: runId, agentRevision: 1 })
      expect(listed.output).toMatchObject({ items: [{ id: runId }], total: 1, page: 0, limit: 50 })
      expect(records.output).toMatchObject({ items: [], total: 0 })
      expect(agent.output.agent).toMatchObject({
        publishedVersion: { revision: 1 },
        draft: { revision: 2 },
      })
      await expectActivityCreated("evaluationConversationRun.create", {
        userId: user.id,
        projectId: project.id,
      })
      await expectActivityCreated("evaluationConversationRun.execute", {
        userId: user.id,
        projectId: project.id,
      })
      await client.close()
    })

    it("evaluates a subset of the dataset", async () => {
      const { project } = await createContext()
      const client = await connect([project.id])
      const agentId = await createAgentWithDraft(client, project.id)
      const datasetId = await createDataset(client, project.id)
      const subset = await call(client, "create_evaluation_dataset_subset", {
        projectId: project.id,
        datasetId,
        name: "Passwords",
      })
      const subsetId: string = subset.output.subset.id

      const empty = await call(client, "run_evaluation", {
        projectId: project.id,
        agentId,
        datasetId,
        subsetId,
      })
      await call(client, "add_dataset_records", {
        projectId: project.id,
        datasetId,
        subsetId,
        records: [{ input: "I forgot my password.", expectedOutput: "Use the reset link." }],
      })
      const started = await call(client, "run_evaluation", {
        projectId: project.id,
        agentId,
        datasetId,
        subsetId,
      })
      const unknownSubset = await call(client, "run_evaluation", {
        projectId: project.id,
        agentId,
        datasetId,
        subsetId: randomUUID(),
      })

      expect(empty.isError).toBe(true)
      expect(empty.text).toBe(EMPTY_SUBSET_ERROR)
      expect(started.isError).toBe(false)
      expect(started.output.run).toMatchObject({ datasetId, subsetId })
      expect(unknownSubset.isError).toBe(true)
      expect(unknownSubset.text).toBe(SUBSET_NOT_FOUND_ERROR)
      expect(await repositories.evaluationConversationRunRepository.count()).toBe(1)
      await client.close()
    })

    it("lists the runs of one agent page by page, newest first", async () => {
      const { project } = await createContext()
      const client = await connect([project.id])
      const agentId = await createAgentWithDraft(client, project.id)
      const otherAgentId = await createAgentWithDraft(client, project.id)
      const datasetId = await createDataset(client, project.id)
      const run = async (evaluatedAgentId: string) =>
        (
          await call(client, "run_evaluation", {
            projectId: project.id,
            agentId: evaluatedAgentId,
            datasetId,
          })
        ).output.run.id as string
      const oldestRunId = await run(agentId)
      await run(otherAgentId)
      const newestRunId = await run(agentId)

      const first = await call(client, "list_evaluation_runs", {
        projectId: project.id,
        agentId,
        limit: 1,
      })
      const second = await call(client, "list_evaluation_runs", {
        projectId: project.id,
        agentId,
        page: 1,
        limit: 1,
      })

      expect(first.output).toMatchObject({ items: [{ id: newestRunId }], total: 2, page: 0 })
      expect(second.output).toMatchObject({ items: [{ id: oldestRunId }], total: 2, page: 1 })
      await client.close()
    })

    it("evaluates the latest published version by default", async () => {
      const { project } = await createContext()
      const client = await connect([project.id])
      const agentId = await createAgentWithDraft(client, project.id)
      const datasetId = await createDataset(client, project.id)

      const { output } = await call(client, "run_evaluation", {
        projectId: project.id,
        agentId,
        datasetId,
      })

      expect(output.run).toMatchObject({ agentRevision: 1, agentRevisionIsDraft: false })
      await client.close()
    })

    it("refuses to evaluate the draft", async () => {
      const { project } = await createContext()
      const client = await connect([project.id])
      const agentId = await createAgentWithDraft(client, project.id)
      const datasetId = await createDataset(client, project.id)

      const { isError, text } = await call(client, "run_evaluation", {
        projectId: project.id,
        agentId,
        datasetId,
        agentRevision: 2,
      })

      expect(isError).toBe(true)
      expect(text).toBe(EVALUATED_VERSION_IS_DRAFT_ERROR)
      expect(await setup.getRepository(EvaluationConversationRun).count()).toBe(0)
      expect(mockEnqueueExecuteRun).not.toHaveBeenCalled()
      await client.close()
    })

    it("answers a version that does not exist as not found", async () => {
      const agentRevision = 7
      const { project } = await createContext()
      const client = await connect([project.id])
      const created = await call(client, "create_agent", {
        projectId: project.id,
        name: "Helpful Assistant",
        instructions: "Answer questions about the product.",
      })
      await publishFirstVersion(created.output.agent.id)
      const datasetId = await createDataset(client, project.id)

      const { isError, text } = await call(client, "run_evaluation", {
        projectId: project.id,
        agentId: created.output.agent.id,
        datasetId,
        agentRevision,
      })

      expect(isError).toBe(true)
      expect(text).toBe(EVALUATED_AGENT_NOT_FOUND_ERROR)
      expect(await setup.getRepository(EvaluationConversationRun).count()).toBe(0)
      await client.close()
    })

    it("refuses without the run grant", async () => {
      const { project } = await createContext()
      const client = await connect(
        [project.id],
        [
          "project.read",
          "agent.create",
          "agent.settings.draft.update",
          "evaluation.conversation.dataset.update",
        ],
      )
      const agentId = await createAgentWithDraft(client, project.id)
      const datasetId = await createDataset(client, project.id)

      const { isError, text } = await call(client, "run_evaluation", {
        projectId: project.id,
        agentId,
        datasetId,
      })

      expect(isError).toBe(true)
      expect(text).toBe(EVALUATION_PROJECT_NOT_FOUND_ERROR)
      expect(mockEnqueueExecuteRun).not.toHaveBeenCalled()
      await client.close()
    })

    it("answers a run of another project as not found", async () => {
      const { project } = await createContext()
      const client = await connect([project.id])

      const { isError, text } = await call(client, "get_evaluation_run", {
        projectId: project.id,
        runId: "6b0c6f3e-6a2d-4f4b-9c55-2f7a2a8f1d10",
      })

      expect(isError).toBe(true)
      expect(text).toBe(RUN_NOT_FOUND_ERROR)
      await client.close()
    })

    describe("description", () => {
      it("starts a run with a description, then replaces and clears it", async () => {
        const { project, user } = await createContext()
        const client = await connect([project.id])
        const agentId = await createAgentWithDraft(client, project.id)
        const datasetId = await createDataset(client, project.id)

        const started = await call(client, "run_evaluation", {
          projectId: project.id,
          agentId,
          datasetId,
          agentRevision: 1,
          description: "  Checks the shorter answers  ",
        })
        const runId: string = started.output.run.id
        const updated = await call(client, "update_evaluation_run_description", {
          projectId: project.id,
          runId,
          description: "The shorter answers keep their score",
        })
        const fetched = await call(client, "get_evaluation_run", { projectId: project.id, runId })
        const cleared = await call(client, "update_evaluation_run_description", {
          projectId: project.id,
          runId,
          description: "",
        })

        expect(started.output.run.description).toBe("Checks the shorter answers")
        expect(updated.isError).toBe(false)
        expect(updated.output.run).toMatchObject({
          id: runId,
          agentRevision: 1,
          description: "The shorter answers keep their score",
        })
        expect(fetched.output.run.description).toBe("The shorter answers keep their score")
        expect(cleared.output.run.description).toBeNull()
        await expectActivityCreated("evaluationConversationRun.update", {
          userId: user.id,
          projectId: project.id,
        })
        await client.close()
      })

      it("answers a run of another project as not found", async () => {
        const { project } = await createContext()
        const client = await connect([project.id])

        const { isError, text } = await call(client, "update_evaluation_run_description", {
          projectId: project.id,
          runId: "6b0c6f3e-6a2d-4f4b-9c55-2f7a2a8f1d10",
          description: "Checks the shorter answers",
        })

        expect(isError).toBe(true)
        expect(text).toBe(RUN_NOT_FOUND_ERROR)
        await client.close()
      })

      it("refuses without the run grant", async () => {
        const { project } = await createContext()
        const client = await connect([project.id], ["evaluation.conversation.dataset.update"])

        const { isError, text } = await call(client, "update_evaluation_run_description", {
          projectId: project.id,
          runId: "6b0c6f3e-6a2d-4f4b-9c55-2f7a2a8f1d10",
          description: "Checks the shorter answers",
        })

        expect(isError).toBe(true)
        expect(text).toBe(EVALUATION_PROJECT_NOT_FOUND_ERROR)
        await client.close()
      })

      it("refuses a project owner who is not an evaluator, even with the grant", async () => {
        const { user, project } = await createOrganizationWithProject(repositories)
        authSubject = user.authSubject!
        const client = await connect([project.id])

        const { isError, text } = await call(client, "update_evaluation_run_description", {
          projectId: project.id,
          runId: "6b0c6f3e-6a2d-4f4b-9c55-2f7a2a8f1d10",
          description: "Checks the shorter answers",
        })

        expect(isError).toBe(true)
        expect(text).toBe(EVALUATION_PROJECT_NOT_FOUND_ERROR)
        await client.close()
      })
    })

    describe("judge instructions", () => {
      const JUDGE_INSTRUCTIONS = "Penalize answers longer than two sentences."

      it("saves the instructions of a run, then gives them to another run", async () => {
        const { project, user } = await createContext()
        const client = await connect([project.id])
        const agentId = await createAgentWithDraft(client, project.id)
        const datasetId = await createDataset(client, project.id)
        const first = await call(client, "run_evaluation", {
          projectId: project.id,
          agentId,
          datasetId,
          judgeInstructions: JUDGE_INSTRUCTIONS,
        })
        const firstRunId: string = first.output.run.id

        const saved = await call(client, "save_judge_instructions", {
          projectId: project.id,
          runId: firstRunId,
        })
        const judgeInstructionId: string = saved.output.judgeInstruction.id
        const listed = await call(client, "list_judge_instructions", { projectId: project.id })
        const firstRun = await call(client, "get_evaluation_run", {
          projectId: project.id,
          runId: firstRunId,
        })
        const reused = await call(client, "run_evaluation", {
          projectId: project.id,
          agentId,
          datasetId,
          judgeInstructionId,
        })

        expect(first.output.run).toMatchObject({ judgeInstructionId: null })
        expect(saved.isError).toBe(false)
        expect(saved.output.judgeInstruction).toMatchObject({
          content: JUDGE_INSTRUCTIONS,
          createdBy: user.name ?? user.email,
        })
        expect(listed.output.judgeInstructions).toMatchObject([{ id: judgeInstructionId }])
        expect(firstRun.output.run).toMatchObject({ judgeInstructionId })
        expect(reused.isError).toBe(false)
        expect(reused.output.run).toMatchObject({
          judgeInstructions: JUDGE_INSTRUCTIONS,
          judgeInstructionId,
        })
        expect(await setup.getRepository(EvaluationJudgeInstruction).count()).toBe(1)
        await expectActivityCreated("evaluationJudgeInstruction.create", {
          userId: user.id,
          projectId: project.id,
        })
        await client.close()
      })

      it("lists the saved instructions of the project only, newest first", async () => {
        const { project, organization, user } = await createContext()
        const other = await createOrganizationWithProject(repositories)
        const save = (content: string, daysAgo: number, inProject = project) =>
          repositories.evaluationJudgeInstructionRepository.save(
            evaluationJudgeInstructionFactory
              .transient({
                organization: inProject === project ? organization : other.organization,
                project: inProject,
                createdByUser: user,
              })
              .build({ content, createdAt: new Date(Date.now() - daysAgo * 86_400_000) }),
          )
        const oldest = await save("Oldest", 5)
        const newest = await save("Newest", 1)
        await save("Of another project", 0, other.project)
        const client = await connect([project.id])

        const { isError, output } = await call(client, "list_judge_instructions", {
          projectId: project.id,
        })

        expect(isError).toBe(false)
        expect(output.judgeInstructions).toMatchObject([
          { id: newest.id, content: "Newest", createdBy: user.name ?? user.email },
          { id: oldest.id, content: "Oldest" },
        ])
        await client.close()
      })

      it("saves a changed text as other instructions, which the run points at", async () => {
        const { project, organization, user } = await createContext()
        const instruction = await repositories.evaluationJudgeInstructionRepository.save(
          evaluationJudgeInstructionFactory
            .transient({ organization, project, createdByUser: user })
            .build({ content: JUDGE_INSTRUCTIONS }),
        )
        const client = await connect([project.id])
        const agentId = await createAgentWithDraft(client, project.id)
        const datasetId = await createDataset(client, project.id)

        const { isError, output } = await call(client, "run_evaluation", {
          projectId: project.id,
          agentId,
          datasetId,
          judgeInstructionId: instruction.id,
          judgeInstructions: "Penalize answers longer than one sentence.",
        })

        expect(isError).toBe(false)
        expect(output.run.judgeInstructions).toBe("Penalize answers longer than one sentence.")
        expect(output.run.judgeInstructionId).not.toBe(instruction.id)
        expect(
          await repositories.evaluationJudgeInstructionRepository.findOneByOrFail({
            id: output.run.judgeInstructionId,
          }),
        ).toMatchObject({ content: "Penalize answers longer than one sentence." })
        await client.close()
      })

      it("answers saved instructions of another project as not found", async () => {
        const { project } = await createContext()
        const other = await createOrganizationWithProject(repositories)
        const instruction = await repositories.evaluationJudgeInstructionRepository.save(
          evaluationJudgeInstructionFactory
            .transient({ organization: other.organization, project: other.project })
            .build(),
        )
        const client = await connect([project.id])
        const agentId = await createAgentWithDraft(client, project.id)
        const datasetId = await createDataset(client, project.id)

        const { isError, text } = await call(client, "run_evaluation", {
          projectId: project.id,
          agentId,
          datasetId,
          judgeInstructionId: instruction.id,
        })

        expect(isError).toBe(true)
        expect(text).toBe(JUDGE_INSTRUCTION_NOT_FOUND_ERROR)
        expect(await setup.getRepository(EvaluationConversationRun).count()).toBe(0)
        expect(mockEnqueueExecuteRun).not.toHaveBeenCalled()
        await client.close()
      })

      it("refuses to save the instructions of a run that gave its judge none", async () => {
        const { project } = await createContext()
        const client = await connect([project.id])
        const agentId = await createAgentWithDraft(client, project.id)
        const datasetId = await createDataset(client, project.id)
        const run = await call(client, "run_evaluation", {
          projectId: project.id,
          agentId,
          datasetId,
        })

        const { isError, text } = await call(client, "save_judge_instructions", {
          projectId: project.id,
          runId: run.output.run.id,
        })

        expect(isError).toBe(true)
        expect(text).toBe("This run gave its judge no instructions")
        expect(await setup.getRepository(EvaluationJudgeInstruction).count()).toBe(0)
        await client.close()
      })

      it("answers a run of another project as not found when saving", async () => {
        const { project } = await createContext()
        const client = await connect([project.id])

        const { isError, text } = await call(client, "save_judge_instructions", {
          projectId: project.id,
          runId: "6b0c6f3e-6a2d-4f4b-9c55-2f7a2a8f1d10",
        })

        expect(isError).toBe(true)
        expect(text).toBe(RUN_NOT_FOUND_ERROR)
        await client.close()
      })

      it("refuses without the run grant", async () => {
        const { project } = await createContext()
        const client = await connect([project.id], ["evaluation.conversation.dataset.update"])

        const { isError, text } = await call(client, "list_judge_instructions", {
          projectId: project.id,
        })

        expect(isError).toBe(true)
        expect(text).toBe(EVALUATION_PROJECT_NOT_FOUND_ERROR)
        await client.close()
      })

      it("refuses a project owner who is not an evaluator, even with the grant", async () => {
        const { user, project } = await createOrganizationWithProject(repositories)
        authSubject = user.authSubject!
        const client = await connect([project.id])

        const { isError, text } = await call(client, "list_judge_instructions", {
          projectId: project.id,
        })

        expect(isError).toBe(true)
        expect(text).toBe(EVALUATION_PROJECT_NOT_FOUND_ERROR)
        await client.close()
      })
    })
  })
})
