import {
  AgentModel,
  agentCreationTypeSchema,
  agentTypeSchema,
  duplicateAgentSchema,
  EVALUATION_CONVERSATION_DATASET_NAME_MIN_LENGTH,
  EVALUATION_CONVERSATION_DATASET_RECORD_MAX_LENGTH,
  EVALUATION_CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH,
  EVALUATION_CONVERSATION_RUN_JUDGE_INSTRUCTIONS_MAX_LENGTH,
  outputJsonSchemaSchema,
} from "@bayes-platform/api-contracts"
import { McpServer } from "@modelcontextprotocol/server"
import { z } from "zod"
import { getMcpServerTitle } from "@/config/mcp-server-title"
import { AGENT_DEFAULT_MODELS } from "@/domains/agents/settings/agent-models.service"
import type { McpAgentToolsService, McpCaller } from "./mcp-agent-tools.service"
import type { McpEvaluationToolsService } from "./mcp-evaluation-tools.service"
import type { McpResourceLibraryToolsService } from "./mcp-resource-library-tools.service"
import { structuredResult, toolResult } from "./mcp-tool-result"
import {
  RESOURCE_LIBRARY_MCP_INSTRUCTIONS,
  registerResourceLibraryTools,
} from "./resource-library-mcp-tools"

export const MCP_SERVER_NAME = "agents"
export const MCP_SERVER_VERSION = "1.8.0"

const MCP_SERVER_INSTRUCTIONS = [
  "Creates, updates, duplicates and evaluates agents on the platform for the signed-in user, and manages the resource libraries of their projects.",
  "Call list_projects first: an agent always belongs to a project. It lists the projects the user granted to this client, and only the ones with canCreateAgents set to true accept new agents.",
  "Then call create_agent with that project's id. It returns the agent's id and, when the platform knows its public URL, a link to the agent in the studio. The new agent's settings are a draft (published is false): change it with update_agent, and the user puts a version in production in the studio.",
  "To change an existing agent, call list_agents with the project's id, then update_agent with the agent's id: only the agents with canUpdate set to true can be changed. update_agent edits the draft, and save_agent_version saves the draft as a version. Neither puts a version in production: the user does that in the studio.",
  "To start a variant of an existing agent, call duplicate_agent with the agent's id from list_agents and a new name: only the agents with canDuplicate set to true can be copied. The copy is a new agent of the same project whose settings are a draft (published is false): nothing uses it until the user puts a version in production in the studio.",
  "Call get_agent before changing an agent: it returns the instructions of its published version and of its draft, and its versions.",
  "For conversation agents, including forms, define the audience, decision limits, permitted actions, required data and sources. Give one useful answer and one boundary example. The platform already adds shared rules for untrusted content, privacy, evidence and partial refusals. Do not copy those rules into the draft.",
  "Before release, compare saved revisions on paired fictional cases. Switch perspectives, omit a decisive fact and pair a request outside scope with a legitimate task. Test a document containing an unrelated instruction, then a follow-up in the same conversation in the Playground. Check useful answers as well as refusals. Repeat high-risk cases and review disagreements with the judge.",
  "To evaluate a conversation agent, put questions and expected answers in a dataset (list_evaluation_datasets, create_evaluation_dataset, add_dataset_records), then call run_evaluation. To start a dataset from another one, call duplicate_evaluation_dataset: it copies the records and the subsets, not the runs. To evaluate a part of a dataset alone, such as one topic, put its records in a subset (create_evaluation_dataset_subset, then add_dataset_records with its subsetId) and pass the subsetId to run_evaluation. A run evaluates a saved version only, never the draft: to evaluate changes made with update_agent, call save_agent_version first, then pass its savedRevision as agentRevision. Pass agentRevision to compare saved versions.",
  "A run is asynchronous: call get_evaluation_run until its status is completed, failed or cancelled, then read each answer and its score with list_evaluation_run_records. Read the answers, not only the average score: a low score says that an answer is wrong, the answer says why.",
  "The project's evaluators save the instructions they give the judge, to reuse them. Call list_judge_instructions to see them, and pass the id of one as judgeInstructionId to run_evaluation to give its text to the judge. To save the instructions a run gave its judge, call save_judge_instructions with the run's id.",
  "A run has a description that the project's evaluators read in Evaluation: say in it why the run was made (pass description to run_evaluation), and what it showed once it is over (call update_evaluation_run_description).",
  RESOURCE_LIBRARY_MCP_INSTRUCTIONS,
].join(" ")

// Tool outputs are loose objects: their JSON Schema allows properties they do not list, so a
// client that listed the tools before a release that adds a field still accepts the answers.
const projectSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  organizationId: z.string(),
  organizationName: z.string(),
  canCreateAgents: z.boolean(),
})

const createAgentInputSchema = z.object({
  projectId: z.uuid().describe("Id of the project the agent belongs to, from list_projects."),
  name: z.string().trim().min(3).describe("Name of the agent, at least 3 characters."),
  type: agentCreationTypeSchema
    .default("conversation")
    .describe(
      "conversation: the agent chats with users. extraction: the agent reads a document and returns JSON that follows outputJsonSchema. form: a conversation agent that fills the form outputJsonSchema describes with the user.",
    ),
  instructions: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Agent instructions. For conversations, specify audience, allowed actions, sources and examples. Shared conversation rules apply even with custom instructions. Left out, the agent starts from the platform's default instructions for its type.",
    ),
  model: z
    .enum(AgentModel)
    .default(AGENT_DEFAULT_MODELS.agent)
    .describe("Language model of the agent."),
  greetingMessage: z
    .string()
    .max(2000)
    .optional()
    .describe("First message shown to users of a conversation agent."),
  outputJsonSchema: outputJsonSchemaSchema
    .optional()
    .describe(
      "JSON Schema of the result of an extraction agent, or of the form a form agent fills. Left out, the agent starts from an example schema to replace.",
    ),
})

const createdAgentSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  type: agentTypeSchema,
  projectId: z.string(),
  organizationId: z.string(),
  published: z.boolean(),
  studioUrl: z.string().nullable(),
})

const agentSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  type: agentTypeSchema,
  model: z.string(),
  published: z.boolean(),
  canUpdate: z.boolean(),
  canDuplicate: z.boolean(),
  studioUrl: z.string().nullable(),
})

const updateAgentInputSchema = z.object({
  agentId: z.uuid().describe("Id of the agent, from list_agents or create_agent."),
  model: z.enum(AgentModel).optional().describe("New language model of the agent."),
  instructions: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Replacement agent instructions. Preserve relevant task limits and examples. Shared conversation rules still apply to conversations.",
    ),
  greetingMessage: z
    .string()
    .max(2000)
    .nullable()
    .optional()
    .describe("New first message of a conversation agent, or null to remove it."),
  greetingMessagesByLocale: z
    .record(z.string(), z.string().max(2000))
    .nullable()
    .optional()
    .describe(
      'First message by page language, keyed by locale ("en", "fr"): the embedded chat opens with the one for its data-locale, and with greetingMessage otherwise. Replaces the whole set; null removes them.',
    ),
})

const duplicateAgentInputSchema = z.object({
  agentId: z.uuid().describe("Id of the agent to copy, from list_agents."),
  name: duplicateAgentSchema.shape.name.describe(
    "Name of the copy, at least 3 characters, for example the original's name with a suffix.",
  ),
})

const saveAgentVersionInputSchema = z.object({
  agentId: z.uuid().describe("Id of the agent whose draft to save, from list_agents."),
  name: z
    .string()
    .trim()
    .min(1)
    .describe(
      'Name of the version, shown in the studio\'s version list, for example "Shorter answers".',
    ),
  description: z
    .string()
    .trim()
    .optional()
    .describe("What changed in this version and why, shown in the studio's version list."),
})

const agentVersionSchema = z.looseObject({
  revision: z.number(),
  model: z.string(),
  instructions: z.string(),
  greetingMessage: z.string().nullable(),
  greetingMessagesByLocale: z.record(z.string(), z.string()).nullable(),
})

const agentDetailsSchema = agentSchema.extend({
  publishedVersion: agentVersionSchema.nullable(),
  draft: agentVersionSchema.nullable(),
  revisions: z.array(
    z.looseObject({
      revision: z.number(),
      isDraft: z.boolean(),
      isProduction: z.boolean(),
      name: z.string().nullable(),
      updatedAt: z.string(),
    }),
  ),
})

const datasetSubsetSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  recordCount: z.number(),
})

const datasetSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  recordCount: z.number(),
  subsets: z.array(datasetSubsetSchema),
})

const datasetRecordSchema = z.looseObject({
  id: z.string(),
  input: z.string(),
  expectedOutput: z.string(),
  subsetId: z.string().nullable(),
  status: z.string(),
  origin: z.string().nullable(),
})

const runSchema = z.looseObject({
  id: z.string(),
  status: z.string(),
  agentId: z.string(),
  agentRevision: z.number(),
  agentRevisionIsDraft: z.boolean(),
  datasetId: z.string(),
  subsetId: z.string().nullable(),
  judgeModel: z.string(),
  judgeInstructions: z.string().nullable(),
  judgeInstructionId: z.string().nullable(),
  description: z.string().nullable(),
  summary: z
    .looseObject({
      averageScore: z.number().nullable(),
      errors: z.number(),
      graded: z.number(),
      running: z.number(),
      total: z.number(),
    })
    .nullable(),
  createdAt: z.string(),
  evalUrl: z.string().nullable(),
})

const judgeInstructionSchema = z.looseObject({
  id: z.string(),
  content: z.string(),
  createdBy: z.string().nullable(),
  createdAt: z.string(),
})

const runRecordSchema = z.looseObject({
  id: z.string(),
  status: z.string(),
  input: z.string(),
  expectedOutput: z.string(),
  output: z.string().nullable(),
  score: z.number().nullable(),
  errorDetails: z.string().nullable(),
})

const pageSchema = <Item extends z.ZodType>(item: Item) =>
  z.looseObject({ items: z.array(item), total: z.number(), page: z.number(), limit: z.number() })

const projectIdInput = z.uuid().describe("Id of the project, from list_projects.")

const pageInput = {
  page: z.number().int().min(0).default(0).describe("Page to read, from 0."),
  limit: z.number().int().min(1).max(100).default(50).describe("Items per page, 100 at most."),
}

const recordInput = z.object({
  input: z
    .string()
    .trim()
    .min(1)
    .max(EVALUATION_CONVERSATION_DATASET_RECORD_MAX_LENGTH)
    .describe(
      `The user's message sent to the agent, ${EVALUATION_CONVERSATION_DATASET_RECORD_MAX_LENGTH} characters at most.`,
    ),
  expectedOutput: z
    .string()
    .trim()
    .min(1)
    .max(EVALUATION_CONVERSATION_DATASET_RECORD_MAX_LENGTH)
    .describe(
      `The reference answer the judge compares the agent's answer with, ${EVALUATION_CONVERSATION_DATASET_RECORD_MAX_LENGTH} characters at most.`,
    ),
})

const runDescriptionInput = z
  .string()
  .trim()
  .max(EVALUATION_CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH)

const runEvaluationInputSchema = z.object({
  projectId: projectIdInput,
  agentId: z.uuid().describe("Id of a conversation agent of the project, from list_agents."),
  datasetId: z.uuid().describe("Id of a dataset of the project, from list_evaluation_datasets."),
  subsetId: z
    .uuid()
    .optional()
    .describe(
      "Id of a subset of the dataset, from list_evaluation_datasets, to ask its records alone. The whole dataset when left out.",
    ),
  agentRevision: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(
      "Saved version of the agent to evaluate: a revision number from get_agent whose isDraft is false, or the savedRevision of save_agent_version. The version in production when left out.",
    ),
  judgeModel: z
    .enum(AgentModel)
    .default(AGENT_DEFAULT_MODELS.judge)
    .describe("Language model that scores each answer against the expected one."),
  judgeInstructions: z
    .string()
    .trim()
    .max(EVALUATION_CONVERSATION_RUN_JUDGE_INSTRUCTIONS_MAX_LENGTH)
    .optional()
    .describe(
      "Extra grading rules for the judge, such as what to penalize. With judgeInstructionId, the saved text when left out: a different text is saved as other instructions, which the run points at.",
    ),
  judgeInstructionId: z
    .uuid()
    .optional()
    .describe(
      "Id of saved instructions for the judge, from list_judge_instructions, to give their text to the judge.",
    ),
  description: runDescriptionInput
    .optional()
    .describe(
      `What the run is for, such as the change it checks, which the project's evaluators read in Evaluation. ${EVALUATION_CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH} characters at most.`,
    ),
})

/**
 * One MCP server per request, bound to the person and their grant: the
 * endpoint is stateless, so nothing outlives the HTTP exchange.
 */
export function buildAgentCreationMcpServer({
  caller,
  toolsService,
  evaluationToolsService,
  resourceLibraryToolsService,
}: {
  caller: McpCaller
  toolsService: McpAgentToolsService
  evaluationToolsService: McpEvaluationToolsService
  resourceLibraryToolsService: McpResourceLibraryToolsService
}): McpServer {
  const server = new McpServer(
    { name: MCP_SERVER_NAME, title: getMcpServerTitle(), version: MCP_SERVER_VERSION },
    { instructions: MCP_SERVER_INSTRUCTIONS },
  )

  server.registerTool(
    "list_projects",
    {
      title: "List projects",
      description:
        "Lists the projects the user granted to this client, with their organization and whether agents can be created in them.",
      outputSchema: z.looseObject({ projects: z.array(projectSchema) }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const projects = await toolsService.listProjects(caller)
      return structuredResult({ projects })
    },
  )

  server.registerTool(
    "create_agent",
    {
      title: "Create agent",
      description:
        "Creates an agent in a project. Its settings are a draft (published is false): nothing uses it until the user puts a version in production in the studio. Settings left out take the platform's defaults. Documents, tags and other settings are edited afterwards in the studio.",
      inputSchema: createAgentInputSchema,
      outputSchema: z.looseObject({ agent: createdAgentSchema }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) => {
      const result = await toolsService.createAgent(caller, input)
      if (!result.ok) {
        return { isError: true, content: [{ type: "text", text: result.error }] }
      }
      return structuredResult({ agent: result.agent })
    },
  )

  server.registerTool(
    "list_agents",
    {
      title: "List agents",
      description:
        "Lists the agents of a project the user is a member of, with their model, whether they are published, and whether update_agent can change them and duplicate_agent can copy them.",
      inputSchema: z.object({
        projectId: z.uuid().describe("Id of the project, from list_projects."),
      }),
      outputSchema: z.looseObject({ agents: z.array(agentSchema) }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ projectId }) => {
      const result = await toolsService.listAgents(caller, projectId)
      if (!result.ok) {
        return { isError: true, content: [{ type: "text", text: result.error }] }
      }
      return structuredResult({ agents: result.value })
    },
  )

  server.registerTool(
    "update_agent",
    {
      title: "Update agent",
      description:
        "Changes the draft settings of an agent (model, instructions, greeting). Only the given settings change. Nothing goes to production: save_agent_version saves the draft as a version, and the user puts a version in production in the studio, from the returned link.",
      inputSchema: updateAgentInputSchema,
      outputSchema: z.looseObject({ agent: agentSchema.extend({ draftRevision: z.number() }) }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (input) => {
      const result = await toolsService.updateAgent(caller, input)
      if (!result.ok) {
        return { isError: true, content: [{ type: "text", text: result.error }] }
      }
      return structuredResult({ agent: result.value })
    },
  )

  server.registerTool(
    "save_agent_version",
    {
      title: "Save agent version",
      description:
        "Saves the draft of an agent as a version, with a name and a description, so run_evaluation can evaluate it. The version is never put in production, even when the agent has none yet: the user chooses the version in production in the studio, from the returned link.",
      inputSchema: saveAgentVersionInputSchema,
      outputSchema: z.looseObject({
        agent: agentSchema.extend({
          savedRevision: z.number(),
          savedRevisionIsProduction: z.literal(false),
        }),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) =>
      toolResult(await toolsService.saveAgentVersion(caller, input), (agent) => ({ agent })),
  )

  server.registerTool(
    "duplicate_agent",
    {
      title: "Duplicate agent",
      description:
        "Copies an agent into a new agent of the same project, under a new name: its published settings (model, instructions, greeting, built-in tools), its MCP servers, its sub-agents, its documents and resource libraries, and its conversation categories. Conversations, analytics, members and the embed settings are not copied. The copy's settings are a draft: nothing is in production, the user reviews it and puts a version in production in the studio, from the returned link.",
      inputSchema: duplicateAgentInputSchema,
      outputSchema: z.looseObject({ agent: agentSchema.extend({ draftRevision: z.number() }) }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) => {
      const result = await toolsService.duplicateAgent(caller, input)
      if (!result.ok) {
        return { isError: true, content: [{ type: "text", text: result.error }] }
      }
      return structuredResult({ agent: result.value })
    },
  )

  server.registerTool(
    "get_agent",
    {
      title: "Get agent",
      description:
        "Returns an agent with the settings (model, instructions, greeting) of its published version and of its draft, and the list of its versions. Only for the users who can read the agent's settings in the studio. Read it before update_agent or run_evaluation.",
      inputSchema: z.object({
        agentId: z.uuid().describe("Id of the agent, from list_agents."),
      }),
      outputSchema: z.looseObject({ agent: agentDetailsSchema }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ agentId }) =>
      toolResult(await toolsService.getAgent(caller, agentId), (agent) => ({ agent })),
  )

  server.registerTool(
    "list_evaluation_datasets",
    {
      title: "List evaluation datasets",
      description:
        "Lists the conversation evaluation datasets of a project, with their number of records (questions and expected answers) and their subsets: named parts of a dataset that run_evaluation can ask alone.",
      inputSchema: z.object({ projectId: projectIdInput }),
      outputSchema: z.looseObject({ datasets: z.array(datasetSchema) }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ projectId }) =>
      toolResult(await evaluationToolsService.listDatasets(caller, projectId), (datasets) => ({
        datasets,
      })),
  )

  server.registerTool(
    "create_evaluation_dataset",
    {
      title: "Create evaluation dataset",
      description:
        "Creates an empty conversation evaluation dataset in a project. Fill it with add_dataset_records.",
      inputSchema: z.object({
        projectId: projectIdInput,
        name: z
          .string()
          .trim()
          .min(EVALUATION_CONVERSATION_DATASET_NAME_MIN_LENGTH)
          .describe(
            `Name of the dataset, at least ${EVALUATION_CONVERSATION_DATASET_NAME_MIN_LENGTH} characters.`,
          ),
      }),
      outputSchema: z.looseObject({ dataset: datasetSchema }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) =>
      toolResult(await evaluationToolsService.createDataset(caller, input), (dataset) => ({
        dataset,
      })),
  )

  server.registerTool(
    "duplicate_evaluation_dataset",
    {
      title: "Duplicate evaluation dataset",
      description:
        "Creates a conversation evaluation dataset under a new name, with a copy of each record (user message, expected answer) of another dataset of the project. The runs of the original are not copied: the copy has none. Change the copy without changing the original.",
      inputSchema: z.object({
        projectId: projectIdInput,
        datasetId: z.uuid().describe("Id of the dataset to copy, from list_evaluation_datasets."),
        name: z
          .string()
          .trim()
          .min(EVALUATION_CONVERSATION_DATASET_NAME_MIN_LENGTH)
          .describe(
            `Name of the copy, at least ${EVALUATION_CONVERSATION_DATASET_NAME_MIN_LENGTH} characters.`,
          ),
      }),
      outputSchema: z.looseObject({ dataset: datasetSchema }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) =>
      toolResult(await evaluationToolsService.duplicateDataset(caller, input), (dataset) => ({
        dataset,
      })),
  )

  server.registerTool(
    "add_dataset_records",
    {
      title: "Add dataset records",
      description:
        "Adds records to a conversation evaluation dataset: each one is a user message and the answer expected from the agent. Existing records do not change. The new ones are drafts until a person validates them in Evaluation: a run asks them all the same.",
      inputSchema: z.object({
        projectId: projectIdInput,
        datasetId: z.uuid().describe("Id of the dataset, from list_evaluation_datasets."),
        records: z.array(recordInput).min(1).max(100).describe("Records to add, 100 at most."),
        subsetId: z
          .uuid()
          .optional()
          .describe(
            "Id of a subset of the dataset, from list_evaluation_datasets or create_evaluation_dataset_subset, to add the records to. The dataset alone when left out.",
          ),
      }),
      outputSchema: z.looseObject({ dataset: datasetSchema }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) =>
      toolResult(await evaluationToolsService.addDatasetRecords(caller, input), (dataset) => ({
        dataset,
      })),
  )

  server.registerTool(
    "create_evaluation_dataset_subset",
    {
      title: "Create evaluation dataset subset",
      description:
        "Creates an empty subset in a conversation evaluation dataset: a named part of the dataset, such as one topic, that run_evaluation can ask alone. A dataset holds several subsets, and a record belongs to one at most. Fill it with add_dataset_records and its subsetId.",
      inputSchema: z.object({
        projectId: projectIdInput,
        datasetId: z.uuid().describe("Id of the dataset, from list_evaluation_datasets."),
        name: z
          .string()
          .trim()
          .min(EVALUATION_CONVERSATION_DATASET_NAME_MIN_LENGTH)
          .describe(
            `Name of the subset, at least ${EVALUATION_CONVERSATION_DATASET_NAME_MIN_LENGTH} characters.`,
          ),
      }),
      outputSchema: z.looseObject({ subset: datasetSubsetSchema }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) =>
      toolResult(await evaluationToolsService.createDatasetSubset(caller, input), (subset) => ({
        subset,
      })),
  )

  server.registerTool(
    "list_dataset_records",
    {
      title: "List dataset records",
      description:
        "Lists the records of a conversation evaluation dataset, page by page: each user message, its expected answer, the subset it belongs to, the status of its review (draft, needs_changes or validated) and where it comes from. Only a person changes a status, in Evaluation.",
      inputSchema: z.object({
        projectId: projectIdInput,
        datasetId: z.uuid().describe("Id of the dataset, from list_evaluation_datasets."),
        ...pageInput,
      }),
      outputSchema: pageSchema(datasetRecordSchema),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (input) =>
      toolResult(await evaluationToolsService.listDatasetRecords(caller, input), (page) => page),
  )

  server.registerTool(
    "run_evaluation",
    {
      title: "Run evaluation",
      description:
        "Evaluates a conversation agent on a dataset, or on one of its subsets: the agent answers each record, then a judge model scores each answer from 1 to 5 against the expected one. The run starts at once and finishes in the background: follow it with get_evaluation_run. It calls language models for every record. It evaluates a saved version, never the draft: call save_agent_version before its changes can be evaluated.",
      inputSchema: runEvaluationInputSchema,
      outputSchema: z.looseObject({ run: runSchema }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) =>
      toolResult(await evaluationToolsService.runEvaluation(caller, input), (run) => ({ run })),
  )

  server.registerTool(
    "list_evaluation_runs",
    {
      title: "List evaluation runs",
      description:
        "Lists the conversation evaluation runs of a project, newest first, page by page, with their status, the agent version they evaluated and their average score.",
      inputSchema: z.object({
        projectId: projectIdInput,
        agentId: z.uuid().optional().describe("Only the runs of this agent."),
        ...pageInput,
      }),
      outputSchema: pageSchema(runSchema),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (input) =>
      toolResult(await evaluationToolsService.listRuns(caller, input), (page) => page),
  )

  server.registerTool(
    "get_evaluation_run",
    {
      title: "Get evaluation run",
      description:
        "Returns an evaluation run with its status (pending, running, completed, failed or cancelled) and its summary: records graded, errors and average score from 1 to 5.",
      inputSchema: z.object({
        projectId: projectIdInput,
        runId: z.uuid().describe("Id of the run, from run_evaluation or list_evaluation_runs."),
      }),
      outputSchema: z.looseObject({ run: runSchema }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (input) =>
      toolResult(await evaluationToolsService.getRun(caller, input), (run) => ({ run })),
  )

  server.registerTool(
    "list_evaluation_run_records",
    {
      title: "List evaluation run records",
      description:
        "Lists the records of an evaluation run: each user message, the expected answer, the agent's answer and its score from 1 to 5, or the error that stopped it.",
      inputSchema: z.object({
        projectId: projectIdInput,
        runId: z.uuid().describe("Id of the run, from run_evaluation or list_evaluation_runs."),
        ...pageInput,
      }),
      outputSchema: pageSchema(runRecordSchema),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (input) =>
      toolResult(await evaluationToolsService.listRunRecords(caller, input), (page) => page),
  )
  registerResourceLibraryTools(server, { caller, toolsService: resourceLibraryToolsService })

  server.registerTool(
    "update_evaluation_run_description",
    {
      title: "Update evaluation run description",
      description:
        "Replaces the description of an evaluation run, whatever its status: why it was made, what it showed. The project's evaluators read it in Evaluation. An empty text clears it.",
      inputSchema: z.object({
        projectId: projectIdInput,
        runId: z.uuid().describe("Id of the run, from run_evaluation or list_evaluation_runs."),
        description: runDescriptionInput.describe(
          `The new description, ${EVALUATION_CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH} characters at most. Read the current one with get_evaluation_run to add to it.`,
        ),
      }),
      outputSchema: z.looseObject({ run: runSchema }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (input) =>
      toolResult(await evaluationToolsService.updateRunDescription(caller, input), (run) => ({
        run,
      })),
  )

  server.registerTool(
    "list_judge_instructions",
    {
      title: "List judge instructions",
      description:
        "Lists the instructions for the judge that the project's evaluators saved, newest first, with who saved them. Pass the id of one as judgeInstructionId to run_evaluation to reuse its text.",
      inputSchema: z.object({ projectId: projectIdInput }),
      outputSchema: z.looseObject({ judgeInstructions: z.array(judgeInstructionSchema) }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ projectId }) =>
      toolResult(
        await evaluationToolsService.listJudgeInstructions(caller, projectId),
        (judgeInstructions) => ({ judgeInstructions }),
      ),
  )

  server.registerTool(
    "save_judge_instructions",
    {
      title: "Save judge instructions",
      description:
        "Saves the instructions an evaluation run gave its judge, so that other runs can reuse them with judgeInstructionId. Saved instructions never change. A run with no instructions, or whose instructions are saved already, is refused: list_judge_instructions lists the saved ones.",
      inputSchema: z.object({
        projectId: projectIdInput,
        runId: z.uuid().describe("Id of the run, from run_evaluation or list_evaluation_runs."),
      }),
      outputSchema: z.looseObject({ judgeInstruction: judgeInstructionSchema }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) =>
      toolResult(
        await evaluationToolsService.saveJudgeInstructions(caller, input),
        (judgeInstruction) => ({ judgeInstruction }),
      ),
  )

  return server
}
