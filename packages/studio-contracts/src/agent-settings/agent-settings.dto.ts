import { projectParamsSchema } from "@bayes-platform/chat-contracts"
import { z } from "zod"

/** The longest greeting an agent can send. */
export const GREETING_MESSAGE_MAX_LENGTH = 2000
/** A page language a greeting is for: "en", "fr", "fr-cg" (`GREETING_LOCALE_PATTERN` of the API). */
export const GREETING_LOCALE_PATTERN = /^[a-zA-Z]{2,3}([-_][a-zA-Z0-9]{2,8})?$/
/** The languages the Studio offers for a greeting: those of the platform. Other codes can be typed. */
export const GREETING_LANGUAGES = ["en", "fr", "de", "es", "it", "pl"] as const
/** The greetings by page language, keyed by locale, as the API checks them. */
export const greetingMessagesByLocaleSchema = z
  .record(z.string().regex(GREETING_LOCALE_PATTERN), z.string().max(GREETING_MESSAGE_MAX_LENGTH))
  .refine((value) => Object.keys(value).length <= 20)
/** The most follow-up questions an agent may suggest after one answer. */
export const FOLLOW_UP_SUGGESTIONS_MAX = 4
/** The longest guidance on the follow-up questions. */
export const FOLLOW_UP_SUGGESTIONS_INSTRUCTIONS_MAX_LENGTH = 2000

/**
 * Whether the agent remembers facts about the person from one conversation to the next: never,
 * after asking, or by itself.
 */
export const agentMemoryModeSchema = z.enum(["off", "ask", "auto"])

export type AgentMemoryModeDto = z.output<typeof agentMemoryModeSchema>

/** Which documents of its project an agent searches: all of them, none, or those of some tags. */
export const documentsRagModeSchema = z.enum(["all", "none", "tags"])

export type DocumentsRagModeDto = z.output<typeof documentsRagModeSchema>

/** The types a field of an agent's form or output can take. */
export const outputFieldTypeSchema = z.enum(["string", "number", "boolean", "object", "array"])

export type OutputFieldTypeDto = z.output<typeof outputFieldTypeSchema>

/**
 * A field of the form an agent fills, or of what an extraction agent returns: the subset of JSON
 * Schema the providers' structured output reads. `items` describes the elements of an array.
 */
export const outputJsonSchemaPropertySchema = z.object({
  type: outputFieldTypeSchema,
  description: z.string().optional(),
  enum: z.array(z.string()).min(1).optional(),
  minimum: z.number().optional(),
  maximum: z.number().optional(),
  get items() {
    return outputJsonSchemaPropertySchema.optional()
  },
})

export type OutputJsonSchemaPropertyDto = z.output<typeof outputJsonSchemaPropertySchema>

/**
 * The form an agent fills (its fillForm tool) or the output of an extraction agent, with the
 * rules the API checks it with: the required and the ordered fields are fields of the schema.
 */
export const outputJsonSchemaSchema = z
  .object({
    type: z.literal("object"),
    required: z.array(z.string()).optional(),
    properties: z.record(z.string(), outputJsonSchemaPropertySchema),
    /** The order of the questions: a map keeps none once stored. */
    propertyOrdering: z.array(z.string()).optional(),
  })
  .refine(
    (schema) => (schema.required ?? []).every((key) => Object.hasOwn(schema.properties, key)),
    "All required keys must be defined in properties",
  )
  .refine(
    (schema) =>
      (schema.propertyOrdering ?? []).every((key) => Object.hasOwn(schema.properties, key)),
    "All propertyOrdering keys must be defined in properties",
  )

export type OutputJsonSchemaDto = z.output<typeof outputJsonSchemaSchema>

/**
 * The session variable that holds the tag a conversation picked for its agent's document tag filter,
 * as `DOCUMENT_TAG_FILTER_VARIABLE` of `packages/api-contracts` names it for the API. The Desk and
 * Evaluation send the pick in the body that starts a session; the playground sends this variable.
 */
export const DOCUMENT_TAG_FILTER_VARIABLE = "document_tag_filter"

/**
 * The document tag filter of an agent, in the `tags` mode: each conversation picks one of `tagIds`,
 * some of the agent's document tags, by name through the session variable
 * `DOCUMENT_TAG_FILTER_VARIABLE`, and the agent then searches only the documents with that tag.
 * `defaultValue` names the tag a conversation takes when it picks none. As `AgentDocumentTagFilterDto`
 * of `packages/api-contracts`, which the API validates against.
 */
export const agentDocumentTagFilterSchema = z.strictObject({
  tagIds: z.array(z.uuid()).min(1).max(100),
  defaultValue: z.string().trim().max(255).nullish(),
})

export type AgentDocumentTagFilterDto = z.output<typeof agentDocumentTagFilterSchema>

/**
 * The settings of an agent the app edits, with the rules the API checks them with
 * (`agentSettingsValidationSchema` of `packages/api-contracts`).
 */
export const agentSettingsFieldsSchema = z.strictObject({
  instructions: z.string(),
  /** `null` takes the greeting away. */
  greetingMessage: z.string().max(GREETING_MESSAGE_MAX_LENGTH).nullable(),
  /**
   * The greeting for each page language: the embedded chat opens with the one of its
   * `data-locale`, and with `greetingMessage` otherwise. `null` takes them all away.
   */
  greetingMessagesByLocale: greetingMessagesByLocaleSchema.nullable(),
  /** The defaults of the `{{variables}}` the instructions declare. `null` clears them. */
  variables: z.record(z.string(), z.string()).nullable(),
  memoryMode: agentMemoryModeSchema,
  /** The model the agent runs: a model of the platform, or the one an added model runs on. */
  model: z.string(),
  /** Set when the agent runs a model its workspace added; `model` is then that model's type. */
  customModelId: z.uuid().nullable(),
  /** The options of the model, such as its temperature, as its options schema describes them. */
  providerOptions: z.record(z.string(), z.unknown()),
  /** Whether the agent's calls take the priority tier of a provider that has one. */
  priorityCallsEnabled: z.boolean(),
  /** The embedding model the agent searches its project's documents with. */
  embeddingModel: z.string(),
  documentsRagMode: documentsRagModeSchema,
  /** The tags whose documents the agent searches, in the `tags` mode. */
  documentTagIds: z.array(z.uuid()),
  /** Each conversation narrows the document search to a tag it picks. `null` removes it. */
  documentTagFilter: agentDocumentTagFilterSchema.nullable(),
  /** The resource libraries the agent can point to. */
  resourceLibraryIds: z.array(z.uuid()),
  /** Whether a conversation agent fills a form during the conversation. */
  fillFormEnabled: z.boolean(),
  /** The form the fillForm tool fills, or what an extraction agent returns. */
  outputJsonSchema: outputJsonSchemaSchema.optional(),
  /** The categories of the project the agent's conversations are sorted in. */
  projectAgentSessionCategoryIds: z.array(z.uuid()),
  followUpSuggestionsEnabled: z.boolean(),
  followUpSuggestionsInstructions: z
    .string()
    .trim()
    .max(FOLLOW_UP_SUGGESTIONS_INSTRUCTIONS_MAX_LENGTH)
    .nullable(),
  followUpSuggestionsMax: z.number().int().min(1).max(FOLLOW_UP_SUGGESTIONS_MAX),
  /** The speech model that transcribes what people dictate. `null` turns the dictation off. */
  dictationModel: z.string().nullable(),
  /** Set when the dictation runs on a model the workspace added; it runs `dictationModel`. */
  dictationCustomModelId: z.uuid().nullable(),
  /** The speech model that reads the replies aloud. `null` turns the reading aloud off. */
  readAloudModel: z.string().nullable(),
  /** Set when the reading aloud runs on a model the workspace added; it runs `readAloudModel`. */
  readAloudCustomModelId: z.uuid().nullable(),
})

/**
 * A change to an agent's draft: any subset of its settings. The API writes it to the draft, which
 * it creates from the newest saved version when the agent has none.
 */
export const updateAgentSettingsInputSchema = agentSettingsFieldsSchema.partial().extend({
  /** The tags that join `documentTagIds`, and those that leave it: the API asks for both. */
  tagsToAdd: z.array(z.string()).optional(),
  tagsToRemove: z.array(z.string()).optional(),
})

export type UpdateAgentSettingsInputDto = z.input<typeof updateAgentSettingsInputSchema>

export const updateAgentSettingsOutputSchema = z.object({ success: z.boolean() })

/** The feature flag of a project whose agents may call their model on the priority tier. */
export const PRIORITY_CALLS_FEATURE_FLAG = "llm-priority-calls" as const

/** A model of the platform, as the catalog of a project lists it. */
export const agentModelOutputSchema = z.object({
  model: z.string(),
  /** The provider that serves it, as the API names it (`VERTEX-3`, `ANTHROPIC`). */
  provider: z.string(),
  /** Whether the project may pick it: not a model behind a flag it lacks, nor a retired one. */
  isAvailable: z.boolean(),
  /** Runs on a server of the operator of the platform. */
  selfHosted: z.boolean(),
  /** Set for a model its provider retires: the day (`YYYY-MM-DD`) and the model to move to. */
  deprecation: z
    .object({ deprecatedOn: z.string(), recommendedReplacement: z.string() })
    .nullable(),
  servedOutsideEu: z.boolean(),
  /**
   * The zones the workspace allows for a Gemini model, from the most protective, the first being
   * the one a call runs in when the agent picked none. `null` for a model that takes no zone.
   */
  locations: z.array(z.enum(["eu", "us", "global"])).nullable(),
  /** The JSON Schema of its options: a temperature, a thinking level, or neither. */
  optionsSchema: z.record(z.string(), z.unknown()),
  /** The options a model starts on when it is picked. */
  defaultOptions: z.record(z.string(), z.unknown()),
})

export type AgentModelOutputDto = z.output<typeof agentModelOutputSchema>

/** What a speech model does: turn a recording into text, or read a text aloud. */
export const speechTaskSchema = z.enum(["transcription", "synthesis"])

export type SpeechTaskDto = z.output<typeof speechTaskSchema>

/** A speech model of the platform, as the catalog of a project lists it. */
export const agentSpeechModelOutputSchema = z.object({
  model: z.string(),
  task: speechTaskSchema,
  /** The name the apps show; the id stays visible beside it. */
  displayName: z.string(),
  /** The vendor the apps group the model under. */
  vendor: z.string(),
  /** The workspace offers it and the platform has a server for it. */
  isAvailable: z.boolean(),
})

export type AgentSpeechModelOutputDto = z.output<typeof agentSpeechModelOutputSchema>

/** The models an agent of a project can run, as `GET .../agent-models` returns them. */
export const agentModelsOutputSchema = z.object({
  /** Every model of the platform, available or not, in catalog order. */
  models: z.array(agentModelOutputSchema),
  /** The model a new agent starts on. */
  defaults: z.object({ agent: z.string() }),
  /** The models the workspace added on servers of its own. */
  customModels: z.array(z.object({ id: z.uuid(), name: z.string(), baseModel: z.string() })),
  /** Who runs the self-hosted models, for their badge: `null` when the platform does not say. */
  selfHostedBy: z.string().nullable(),
  /** Every speech model of the platform, available or not, in catalog order. */
  speechModels: z.array(agentSpeechModelOutputSchema),
  /** The speech models the workspace added on servers of its own, with the task each does. */
  speechCustomModels: z.array(
    z.object({ id: z.uuid(), name: z.string(), baseModel: z.string(), task: speechTaskSchema }),
  ),
})

export type AgentModelsOutputDto = z.output<typeof agentModelsOutputSchema>

/** The feature flags of a project that open a part of an agent's settings. */
export const EMBEDDING_MODELS_FEATURE_FLAG = "embedding-models" as const
export const AGENT_MEMORY_FEATURE_FLAG = "agent-memory" as const
export const AGENT_MCP_FEATURE_FLAG = "agent-mcp" as const
export const AGENT_ORCHESTRATION_FEATURE_FLAG = "agent-orchestration" as const
export const AGENT_EMBED_FEATURE_FLAG = "agent-embed" as const

/** The longest notice pinned above an embedded conversation. */
export const EMBED_BANNER_TEXT_MAX_LENGTH = 300

/** The shortest name an agent can have. */
export const AGENT_NAME_MIN_LENGTH = 3

/** The name of an agent, with the rule the API checks it with, on a new agent, a copy or a rename. */
export const agentNameSchema = z.string().trim().min(AGENT_NAME_MIN_LENGTH)

/** The name of an agent, with the rule the API checks it with. */
export const renameAgentInputSchema = z.strictObject({ name: agentNameSchema })

/** A tag of a project's documents. */
export const documentTagOutputSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().optional(),
})

export type DocumentTagOutputDto = z.output<typeof documentTagOutputSchema>

/** The tag the platform gives the documents a person may download from a reply's sources. */
export const PUBLIC_DOCUMENTS_TAG_NAME = "public-documents" as const

/** A new tag of a project's documents, by its name. */
export const createDocumentTagInputSchema = z.strictObject({ name: z.string().trim().min(1) })

/** A resource library of a project. */
export const resourceLibraryOutputSchema = z.object({ id: z.uuid(), title: z.string() })

export type ResourceLibraryOutputDto = z.output<typeof resourceLibraryOutputSchema>

/**
 * The embedding models of the platform, as the API names them, with the name the apps show and
 * the size of their vectors. A project embeds its documents with those it enabled.
 */
export const EMBEDDING_MODELS = [
  { name: "gemini-embedding-001", label: "Gemini Embedding 001", dimensions: 3072 },
  { name: "BAAI/bge-m3", label: "BGE-M3", dimensions: 1024 },
] as const

/**
 * An embedding model of a project: its documents are searchable with it once it is completed.
 * While it is pending or processing, a job embeds the project's chunks and `processedChunks`
 * grows; a failed one says why in `error`, and enabling it again goes on from there.
 */
export const projectEmbeddingModelOutputSchema = z.object({
  id: z.uuid(),
  modelName: z.string(),
  status: z.enum(["pending", "processing", "completed", "failed"]),
  totalChunks: z.number(),
  processedChunks: z.number(),
  error: z.string().nullish(),
  /** The model new agents of the project search with: one per project. */
  isDefault: z.boolean(),
})

export type ProjectEmbeddingModelOutputDto = z.output<typeof projectEmbeddingModelOutputSchema>

/** Enables an embedding model on a project, which embeds the project's documents with it. */
export const enableEmbeddingModelInputSchema = z.strictObject({
  modelName: z.enum(EMBEDDING_MODELS.map((model) => model.name)),
})

export type EmbeddingModelNameDto = z.output<typeof enableEmbeddingModelInputSchema>["modelName"]

/** Makes a completed model the project's default: the only change a model takes. */
export const defaultEmbeddingModelInputSchema = z.strictObject({ isDefault: z.literal(true) })

/** The path params of an embedding model of a project. */
export const projectEmbeddingModelParamsSchema = z.strictObject({
  ...projectParamsSchema.shape,
  projectEmbeddingModelId: z.uuid(),
})

/** A category a project's agents sort their conversations in. */
export const sessionCategoryOutputSchema = z.object({ id: z.uuid(), name: z.string() })

export type SessionCategoryOutputDto = z.output<typeof sessionCategoryOutputSchema>

/** A project of an organization, with the categories its agents' conversations are sorted in. */
export const projectCategoriesOutputSchema = z.object({
  id: z.uuid(),
  agentSessionCategories: z.array(sessionCategoryOutputSchema),
})

/** An MCP server of a project, or one the platform provides to every project. */
export const mcpServerOutputSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  url: z.string(),
  /** Provided by the platform: only turned on or off for an agent. */
  isBuiltIn: z.boolean(),
  /** How the server is signed in to: an OAuth one may wait for its authorization, or have lost it. */
  authStatus: z.enum(["none", "apiKey", "oauthPending", "oauthConnected", "oauthExpired"]),
})

export type McpServerOutputDto = z.output<typeof mcpServerOutputSchema>

/** Why a connection to an MCP server failed, as the API sorts it. */
export const mcpServerConnectionErrorCodeSchema = z.enum([
  "unauthorized",
  "forbidden",
  "notFound",
  "httpError",
  "unreachable",
  "timeout",
  "notMcp",
  "urlNotAllowed",
  "unknown",
])

export type McpServerConnectionErrorCodeDto = z.output<typeof mcpServerConnectionErrorCodeSchema>

/** One live connection to an MCP server: whether it answers, and with which tools. */
export const mcpServerInspectionOutputSchema = z.object({
  status: z.enum(["connected", "authorizationRequired", "failed"]),
  tools: z.array(z.object({ name: z.string(), description: z.string().nullable() })),
  error: z
    .object({
      code: mcpServerConnectionErrorCodeSchema,
      /** The HTTP status the server answered with, when it answered. */
      httpStatus: z.number().nullable(),
      /** What the client reported, shortened. */
      detail: z.string(),
    })
    .nullable(),
})

export type McpServerInspectionOutputDto = z.output<typeof mcpServerInspectionOutputSchema>

/** The path params of an MCP server of a project. */
export const mcpServerParamsSchema = z.strictObject({
  ...projectParamsSchema.shape,
  mcpServerId: z.uuid(),
})

/** The params of the routes that turn an MCP server on or off for an agent. */
export const agentMcpServerParamsSchema = z.strictObject({
  organizationId: z.uuid(),
  projectId: z.uuid(),
  mcpServerId: z.uuid(),
  agentId: z.uuid(),
})

/**
 * How an agent uses a sub-agent: it calls it as a tool for one exchange and answers itself, or
 * hands the conversation over to it until the sub-agent hands it back.
 */
export const subAgentModeSchema = z.enum(["relay", "handoff"])

export type SubAgentModeDto = z.output<typeof subAgentModeSchema>

/** The longest description of a sub-agent's tool. */
export const SUB_AGENT_DESCRIPTION_MAX_LENGTH = 2000
/** The most sub-agents an agent can call. */
export const SUB_AGENTS_MAX = 20

/** A sub-agent an agent can call, as `GET .../sub-agents` returns it. */
export const subAgentOutputSchema = z.object({
  childAgentId: z.uuid(),
  toolName: z.string(),
  description: z.string(),
  enabled: z.boolean(),
  mode: subAgentModeSchema,
})

/** A sub-agent to save, with the rules the API checks it with. */
export const subAgentInputSchema = z.strictObject({
  childAgentId: z.uuid(),
  toolName: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/),
  description: z.string().trim().max(SUB_AGENT_DESCRIPTION_MAX_LENGTH),
  enabled: z.boolean(),
  mode: subAgentModeSchema,
})

export type SubAgentInputDto = z.output<typeof subAgentInputSchema>

/** Every sub-agent of an agent: a save replaces them all. */
export const replaceSubAgentsInputSchema = z.strictObject({
  subAgents: z.array(subAgentInputSchema).max(SUB_AGENTS_MAX),
})

/**
 * How an agent is integrated outside the platform, which says who checks the allowed sites: the
 * platform's own chat, in a frame on a site or on the public page (`widget`), or a chat its
 * owner builds on the public API (`api`).
 */
export const EMBED_INTEGRATION_MODES = ["widget", "api"] as const

export const embedIntegrationModeSchema = z.enum(EMBED_INTEGRATION_MODES)

export type EmbedIntegrationModeDto = z.output<typeof embedIntegrationModeSchema>

/** How an agent is embedded outside the platform, as `GET .../embed-config` returns it. */
export const embedConfigOutputSchema = z.object({
  embedToken: z.string(),
  isEnabled: z.boolean(),
  integrationMode: embedIntegrationModeSchema,
  /** The origins (`https://site.example`) allowed to use the agent: none means no check. */
  allowedOrigins: z.array(z.string()),
  /** Whether the chat opens as a page of its own, outside a frame, from a link or a QR code. */
  isPublicPageEnabled: z.boolean(),
  title: z.string().nullable(),
  logoUrl: z.string().nullable(),
  primaryColor: z.string().nullable(),
  /** A notice pinned above the conversation in the public page and the widget. */
  bannerText: z.string().nullable(),
})

export type EmbedConfigOutputDto = z.output<typeof embedConfigOutputSchema>

/** A change to how an agent is embedded: any subset of its configuration. */
export const updateEmbedConfigInputSchema = z.strictObject({
  isEnabled: z.boolean().optional(),
  integrationMode: embedIntegrationModeSchema.optional(),
  /** Each entry is an origin, `http(s)://host[:port]`, with no path: the API refuses any other. */
  allowedOrigins: z.array(z.string()).optional(),
  isPublicPageEnabled: z.boolean().optional(),
  title: z.string().nullable().optional(),
  logoUrl: z.string().nullable().optional(),
  primaryColor: z.string().nullable().optional(),
  bannerText: z.string().nullable().optional(),
})

export type UpdateEmbedConfigInputDto = z.input<typeof updateEmbedConfigInputSchema>

/** The params of the routes that act on one version of an agent's settings, by its revision. */
export const agentRevisionParamsSchema = z.strictObject({
  organizationId: z.uuid(),
  projectId: z.uuid(),
  agentId: z.uuid(),
  /** A whole number, which travels in the path as text. */
  revision: z.codec(z.string().trim().min(1), z.number().int(), {
    decode: (text) => Number(text),
    encode: (revision) => String(revision),
  }),
})

export type AgentRevisionParamsDto = z.output<typeof agentRevisionParamsSchema>

/**
 * What saving the draft as a version takes: a name and a description, both optional, and whether
 * the version goes in production at once. The first saved version always does.
 */
export const saveVersionInputSchema = z.strictObject({
  revisionName: z.string().optional(),
  revisionDesc: z.string().optional(),
  setAsProduction: z.boolean().optional(),
})

export type SaveVersionInputDto = z.input<typeof saveVersionInputSchema>
