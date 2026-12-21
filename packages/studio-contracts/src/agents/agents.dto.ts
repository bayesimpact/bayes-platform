import { z } from "zod"
import {
  agentMemoryModeSchema,
  agentNameSchema,
  documentsRagModeSchema,
} from "../agent-settings/agent-settings.dto"

/** The permission, held on an agent, that lets its managers change it and its settings. */
export { AGENT_CREATE_PERMISSION, AGENT_UPDATE_PERMISSION } from "@bayes-platform/permissions"

/** What an agent does: hold a conversation, or extract data from documents. */
export const agentTypeSchema = z.enum(["conversation", "extraction"])

export type AgentTypeDto = z.output<typeof agentTypeSchema>

/** The settings of an agent at one revision. The app reads only these fields. */
const agentRevisionOutputSchema = z.object({
  /** The number of the revision, which names it: v3. */
  number: z.number(),
  /** The name its author gave it when saving it: none for a draft. */
  name: z.string().nullish(),
  /** What its author said it changes, when saving it. */
  description: z.string().nullish(),
  /** The message a conversation opens with, when the agent has one. */
  greetingMessage: z.string().optional(),
})

/**
 * An agent of a project, as
 * `GET organizations/:organizationId/projects/:projectId/agents-with-drafts` returns it: every
 * agent the person can read, the ones never saved included, since the Studio is where a draft
 * is written. The app reads only these fields.
 */
export const projectAgentOutputSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  type: agentTypeSchema,
  projectId: z.uuid(),
  /** The permission keys the person holds on the agent. */
  permissions: z.array(z.string()),
  /** The draft of its settings, when it has one: what the playground runs first. */
  draftRevision: agentRevisionOutputSchema.optional(),
  /** Its newest saved settings, which the playground runs when there is no draft. */
  latestSavedRevision: agentRevisionOutputSchema.optional(),
  /** Its settings in production. Missing while the agent was never saved. */
  currentRevision: agentRevisionOutputSchema.optional(),
})

export type ProjectAgentOutputDto = z.output<typeof projectAgentOutputSchema>

/**
 * What a new agent starts as. "form" is not a type of agent: it is a conversation agent with its
 * fillForm tool on and an example form.
 */
export const agentCreationTypeSchema = z.enum(["conversation", "extraction", "form"])

export type AgentCreationTypeDto = z.output<typeof agentCreationTypeSchema>

/**
 * A new agent: a name and what it starts as. The API sets everything else from the type, and the
 * agent's settings start as a draft.
 */
export const createAgentInputSchema = z.strictObject({
  name: agentNameSchema,
  type: agentCreationTypeSchema,
})

/**
 * The settings a copy of an agent starts from: the version in production, or the draft the
 * editor shows. An agent without a draft gives its version in production, and one never saved
 * gives its draft, whatever the choice.
 */
export const agentDuplicationSourceSchema = z.enum(["published", "draft"])

export type AgentDuplicationSourceDto = z.output<typeof agentDuplicationSourceSchema>

/** A copy of an agent: its name, and the settings it starts from. */
export const duplicateAgentInputSchema = z.strictObject({
  name: agentNameSchema,
  source: agentDuplicationSourceSchema,
})

/**
 * A version of an agent's settings, as `GET .../agents/:agentId/settings` returns it: the saved
 * versions and the draft when there is one. An archived version is not listed. The app reads
 * only these fields.
 */
export const agentVersionOutputSchema = z.object({
  id: z.uuid(),
  revision: z.number(),
  /** The name its author gave it when saving it: none for a draft, which the API sends as null. */
  name: z.string().nullish(),
  /** What its author said it changes, when saving it. */
  description: z.string().nullish(),
  isDraft: z.boolean(),
  /** The version every live channel runs with: one at most, never the draft. */
  isProduction: z.boolean(),
  updatedAt: z.number(),
  /** Its instructions, which declare its `{{variables}}`. */
  instructions: z.string(),
  /** The defaults of the `{{variables}}` its instructions declare. */
  variables: z.record(z.string(), z.string()).nullable(),
  /** The message a conversation opens with, when the version has one. */
  greetingMessage: z.string().optional(),
  /** The greeting for each page language, keyed by locale ("en", "fr-cg"), when it has some. */
  greetingMessagesByLocale: z.record(z.string(), z.string()).nullish(),
  memoryMode: agentMemoryModeSchema,
  model: z.string(),
  customModelId: z.uuid().nullable(),
  providerOptions: z.record(z.string(), z.unknown()),
  priorityCallsEnabled: z.boolean(),
  embeddingModel: z.string(),
  documentsRagMode: documentsRagModeSchema,
  documentTagIds: z.array(z.uuid()),
  /**
   * Each conversation narrows the document search to one of `tagIds`, picked by name through the
   * session variable `DOCUMENT_TAG_FILTER_VARIABLE`; `defaultValue` is the pick when there is none.
   * Null: no scope. It applies in the `tags` mode alone.
   */
  documentTagFilter: z
    .object({
      tagIds: z.array(z.uuid()),
      defaultValue: z.string().nullish(),
    })
    .nullish(),
  resourceLibraryIds: z.array(z.uuid()),
  fillFormEnabled: z.boolean(),
  /** The form of the fillForm tool, or an extraction agent's output: read as it is stored. */
  outputJsonSchema: z.record(z.string(), z.unknown()).optional(),
  projectAgentSessionCategoryIds: z.array(z.uuid()),
  /** The categories a conversation of the agent already holds: they cannot be taken away. */
  usedProjectAgentSessionCategoryIds: z.array(z.uuid()),
  /** The MCP servers of the project, each on or off for the agent. */
  mcpServers: z.array(z.object({ id: z.uuid(), name: z.string(), enabled: z.boolean() })),
  followUpSuggestionsEnabled: z.boolean(),
  followUpSuggestionsInstructions: z.string().nullable(),
  followUpSuggestionsMax: z.number(),
  /** The speech model of the dictation, and the added model it runs on: `null` when it is off. */
  dictationModel: z.string().nullable(),
  dictationCustomModelId: z.uuid().nullable(),
  /** The speech model that reads the replies aloud, and the added model it runs on. */
  readAloudModel: z.string().nullable(),
  readAloudCustomModelId: z.uuid().nullable(),
})

export type AgentVersionOutputDto = z.output<typeof agentVersionOutputSchema>
