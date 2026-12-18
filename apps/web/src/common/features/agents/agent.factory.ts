import {
  AGENT_CONVERSATION_SESSION_CREATE_PERMISSION,
  AGENT_EXTRACTION_SESSION_CREATE_PERMISSION,
  AGENT_SCOPED_PERMISSIONS,
  AgentModel,
  AgentProvider,
  supportsVertexLocations,
} from "@bayes-platform/api-contracts"
import { faker } from "@faker-js/faker"
import { Factory } from "fishery"
import type { LegacyMembershipRole } from "@/common/features/memberships/membership-roles"
import type { Project } from "@/common/features/projects/projects.models"
import type { Agent, AgentModelEntry, AgentModelsCatalog } from "./agents.models"

type AgentTransientParams = {
  project: Project
  /** False for an agent that was never published, such as a fresh copy: a draft revision only. */
  published?: boolean
  /** The viewer's role on the agent: an owner or admin manages it, a member only uses it. */
  role?: LegacyMembershipRole
}

const AGENT_NAMES = [
  "Helpful Assistant",
  "Research Agent",
  "Drafting Helper",
  "Summary Bot",
  "Triage Assistant",
  "Support Agent",
]

/** What the API exposes to an agent member: the keys to open a session, and no studio action. */
const MEMBER_PERMISSIONS = [
  AGENT_CONVERSATION_SESSION_CREATE_PERMISSION,
  AGENT_EXTRACTION_SESSION_CREATE_PERMISSION,
]

class AgentFactory extends Factory<Agent, AgentTransientParams> {
  /** A fresh copy: never published, with its settings in draft revision 1. */
  unpublished() {
    return this.transient({ published: false }).params({ draftRevision: { number: 1 } })
  }
}

export const agentFactory = AgentFactory.define(({ params, transientParams }) => {
  const { project, published = true, role = "owner" } = transientParams
  if (!project) {
    throw new Error("Project must be provided in transient params to build an Agent")
  }

  const types = ["conversation", "extraction"] as const
  const currentRevision = published
    ? {
        name: params.currentRevision?.name,
        description: params.currentRevision?.description,
        updatedAt: params.currentRevision?.updatedAt ?? faker.date.recent().getTime(),
        number: params.currentRevision?.number ?? 1,
      }
    : undefined
  return {
    createdAt: params.createdAt ?? faker.date.past().getTime(),
    id: params.id ?? faker.string.uuid(),
    name: params.name ?? faker.helpers.arrayElement(AGENT_NAMES),
    projectId: project.id,
    type: params.type ?? faker.helpers.arrayElement(types),
    currentRevision,
    // By default the newest saved revision is the one in production.
    latestSavedRevision: params.latestSavedRevision
      ? {
          name: params.latestSavedRevision.name,
          description: params.latestSavedRevision.description,
          updatedAt: params.latestSavedRevision.updatedAt ?? faker.date.recent().getTime(),
          number: params.latestSavedRevision.number ?? 1,
        }
      : currentRevision,
    draftRevision: params.draftRevision
      ? {
          name: params.draftRevision.name,
          description: params.draftRevision.description,
          updatedAt: params.draftRevision.updatedAt ?? faker.date.recent().getTime(),
          number: params.draftRevision.number ?? 1,
        }
      : undefined,
    permissions:
      params.permissions ??
      (role === "member" ? [...MEMBER_PERMISSIONS] : [...AGENT_SCOPED_PERMISSIONS]),
  } satisfies Agent
})

/** The default models the API returns (a new agent, a new evaluation run's judge). */
export const defaultAgentModels: AgentModelsCatalog["defaults"] = {
  agent: AgentModel.Gemini35FlashLite,
  judge: AgentModel.Gemini35FlashLite,
}

const ALWAYS_AVAILABLE_PROVIDERS = [
  AgentProvider.Vertex,
  AgentProvider.Vertex3,
  AgentProvider.Vertex4,
]

const JSON_SCHEMA_DRAFT = "https://json-schema.org/draft/2020-12/schema"
const TEMPERATURE_SCHEMA = { type: "number", minimum: 0, maximum: 2 }
const ALL_THINKING_LEVELS = ["minimal", "low", "medium", "high"]

/** The options of a model that only takes a temperature, as the API's JSON Schema renders them. */
const temperatureOnlyOptions = {
  optionsSchema: {
    $schema: JSON_SCHEMA_DRAFT,
    type: "object",
    properties: { temperature: TEMPERATURE_SCHEMA },
    required: ["temperature"],
    additionalProperties: false,
  },
  defaultOptions: { temperature: 0 },
}

/** A temperature-only model whose recommended default temperature is not 0. */
const temperatureOnlyOptionsDefaultingTo = (temperature: number) => ({
  ...temperatureOnlyOptions,
  defaultOptions: { temperature },
})

/** The options of a Claude 5.x model: an effort only, Claude rejects a temperature. */
const claudeOptions = {
  optionsSchema: {
    $schema: JSON_SCHEMA_DRAFT,
    type: "object",
    properties: {
      providerOptions: {
        type: "object",
        properties: {
          anthropic: {
            type: "object",
            properties: {
              effort: { type: "string", enum: ["low", "medium", "high"] },
            },
            required: ["effort"],
            additionalProperties: false,
          },
        },
        required: ["anthropic"],
        additionalProperties: false,
      },
    },
    required: ["providerOptions"],
    additionalProperties: false,
  },
  defaultOptions: { providerOptions: { anthropic: { effort: "medium" } } },
}

/** The options of an OpenAI model: a reasoning effort only. */
const openAIOptions = {
  optionsSchema: {
    $schema: JSON_SCHEMA_DRAFT,
    type: "object",
    properties: {
      providerOptions: {
        type: "object",
        properties: {
          openai: {
            type: "object",
            properties: {
              reasoningEffort: { type: "string", enum: ["none", "low", "medium", "high"] },
            },
            required: ["reasoningEffort"],
            additionalProperties: false,
          },
        },
        required: ["openai"],
        additionalProperties: false,
      },
    },
    required: ["providerOptions"],
    additionalProperties: false,
  },
  defaultOptions: { providerOptions: { openai: { reasoningEffort: "low" } } },
}

/**
 * The options of a Gemma 4 model served on vLLM: a temperature, and a thinking switch. Gemma 4
 * has no thinking levels, only on or off, so the levels are "none" and "on".
 */
const gemmaOptions = {
  optionsSchema: {
    $schema: JSON_SCHEMA_DRAFT,
    type: "object",
    properties: {
      temperature: TEMPERATURE_SCHEMA,
      providerOptions: {
        type: "object",
        properties: {
          gemma: {
            type: "object",
            properties: { thinkingLevel: { type: "string", enum: ["none", "on"] } },
            required: ["thinkingLevel"],
            additionalProperties: false,
          },
        },
        required: ["gemma"],
        additionalProperties: false,
      },
    },
    required: ["temperature", "providerOptions"],
    additionalProperties: false,
  },
  defaultOptions: { temperature: 1, providerOptions: { gemma: { thinkingLevel: "none" } } },
}

/** The options of a Gemini 3.x or 4 model: a thinking level, and a temperature for the oldest ones. */
function vertexOptions({
  temperature,
  levels,
  defaultLevel,
}: {
  temperature?: number
  levels: string[]
  defaultLevel: string
}) {
  const vertex = {
    type: "object",
    properties: {
      sharedRequestType: { type: "string", enum: ["priority", "flex"] },
      thinkingConfig: {
        type: "object",
        properties: {
          thinkingLevel: { type: "string", enum: levels },
          includeThoughts: { type: "boolean" },
        },
        required: ["thinkingLevel", "includeThoughts"],
        additionalProperties: false,
      },
      location: { type: "string", enum: ["eu", "us", "global"] },
    },
    required: ["thinkingConfig"],
    additionalProperties: false,
  }
  const providerOptions = {
    type: "object",
    properties: { vertex },
    required: ["vertex"],
    additionalProperties: false,
  }
  return {
    optionsSchema: {
      $schema: JSON_SCHEMA_DRAFT,
      type: "object",
      properties: {
        ...(temperature !== undefined ? { temperature: TEMPERATURE_SCHEMA } : {}),
        providerOptions,
      },
      required: [...(temperature !== undefined ? ["temperature"] : []), "providerOptions"],
      additionalProperties: false,
    },
    defaultOptions: {
      ...(temperature !== undefined ? { temperature } : {}),
      providerOptions: {
        vertex: { thinkingConfig: { thinkingLevel: defaultLevel, includeThoughts: true } },
      },
    },
  }
}

/** The catalog of the API, model by model (the test model is never listed). */
const CATALOG: Omit<AgentModelEntry, "isAvailable" | "selfHosted" | "locations">[] = [
  {
    model: AgentModel.Gemini25Flash,
    provider: AgentProvider.Vertex,
    deprecation: {
      deprecatedOn: "2026-09-30",
      recommendedReplacement: AgentModel.Gemini35FlashLite,
    },
    servedOutsideEu: false,
    ...temperatureOnlyOptions,
  },
  {
    model: AgentModel.Gemini25Pro,
    provider: AgentProvider.Vertex,
    deprecation: { deprecatedOn: "2026-09-30", recommendedReplacement: AgentModel.Gemini35Flash },
    servedOutsideEu: false,
    ...temperatureOnlyOptions,
  },
  ...[
    {
      model: AgentModel.Gemini31FlashLite,
      ...vertexOptions({ temperature: 1, levels: ALL_THINKING_LEVELS, defaultLevel: "minimal" }),
    },
    {
      model: AgentModel.Gemini35FlashLite,
      ...vertexOptions({ levels: ALL_THINKING_LEVELS, defaultLevel: "minimal" }),
    },
    {
      model: AgentModel.Gemini35Flash,
      ...vertexOptions({ temperature: 1, levels: ALL_THINKING_LEVELS, defaultLevel: "medium" }),
    },
    {
      model: AgentModel.Gemini36Flash,
      ...vertexOptions({ levels: ALL_THINKING_LEVELS, defaultLevel: "medium" }),
    },
    // Minimal was removed from 3.7 and up.
    {
      model: AgentModel.Gemini37Flash,
      ...vertexOptions({ levels: ["low", "medium", "high"], defaultLevel: "medium" }),
    },
    {
      model: AgentModel.Gemini38Flash,
      ...vertexOptions({ levels: ["low", "medium", "high"], defaultLevel: "medium" }),
    },
  ].map((entry) => ({
    ...entry,
    provider: AgentProvider.Vertex3,
    deprecation: null,
    servedOutsideEu: false,
  })),
  ...[
    {
      model: AgentModel.Gemini4Argon,
      servedOutsideEu: false,
      ...vertexOptions({ levels: ["low", "medium", "high"], defaultLevel: "medium" }),
    },
    // Carbon only answers on Vertex AI's global endpoint, and too slowly on high.
    {
      model: AgentModel.Gemini4Carbon,
      servedOutsideEu: true,
      ...vertexOptions({ levels: ["low", "medium"], defaultLevel: "low" }),
    },
    {
      model: AgentModel.Gemini4Hydrogen,
      servedOutsideEu: false,
      ...vertexOptions({ levels: ["low", "medium", "high"], defaultLevel: "medium" }),
    },
  ].map((entry) => ({ ...entry, provider: AgentProvider.Vertex4, deprecation: null })),
  {
    model: AgentModel.MedGemma10_27B,
    provider: AgentProvider.MedGemma,
    deprecation: {
      deprecatedOn: "2026-10-23",
      recommendedReplacement: AgentModel.Gemma4_26B,
    },
    servedOutsideEu: false,
    ...temperatureOnlyOptions,
  },
  {
    model: AgentModel.Gemma4_26B,
    provider: AgentProvider.Gemma,
    deprecation: null,
    servedOutsideEu: false,
    ...gemmaOptions,
  },
  {
    model: AgentModel.Gemma4_31B,
    provider: AgentProvider.Gemma,
    deprecation: null,
    servedOutsideEu: false,
    ...gemmaOptions,
  },
  {
    model: AgentModel.MistralSmall31_24B,
    provider: AgentProvider.Mistral,
    deprecation: {
      deprecatedOn: "2026-10-20",
      recommendedReplacement: AgentModel.MistralSmall32_24B,
    },
    servedOutsideEu: false,
    ...temperatureOnlyOptions,
  },
  {
    model: AgentModel.MistralSmall32_24B,
    provider: AgentProvider.Mistral,
    deprecation: null,
    servedOutsideEu: false,
    ...temperatureOnlyOptionsDefaultingTo(0.15),
  },
  {
    model: AgentModel.Qwen38_27B,
    provider: AgentProvider.Qwen,
    deprecation: null,
    servedOutsideEu: false,
    ...temperatureOnlyOptionsDefaultingTo(0.7),
  },
  ...[
    AgentModel.ClaudeSonnet55,
    AgentModel.ClaudeHaiku55,
    AgentModel.ClaudeOpus5,
    AgentModel.ClaudeOpus55,
  ].map((model) => ({
    model,
    provider: AgentProvider.Anthropic,
    deprecation: null,
    servedOutsideEu: false,
    ...claudeOptions,
  })),
  ...[AgentModel.Gpt54, AgentModel.Gpt54Mini].map((model) => ({
    model,
    provider: AgentProvider.OpenAI,
    deprecation: null,
    servedOutsideEu: true,
    ...openAIOptions,
  })),
]

/** Models past their deprecation date: the API no longer offers them. */
const RETIRED_MODELS: AgentModel[] = [
  AgentModel.Gemini25Flash,
  AgentModel.Gemini25Pro,
  AgentModel.MistralSmall31_24B,
  AgentModel.MedGemma10_27B,
]

/** The default options of a model, as the API sends them. */
export function catalogDefaultOptions(model: string): Record<string, unknown> {
  return CATALOG.find((entry) => entry.model === model)?.defaultOptions ?? {}
}

type AgentModelsCatalogTransientParams = {
  /** Providers the project may pick on top of the Vertex ones (its feature flags). */
  flaggedProviders: AgentProvider[]
}

const SELF_HOSTED_PROVIDERS: AgentProvider[] = [
  AgentProvider.Gemma,
  AgentProvider.MedGemma,
  AgentProvider.Mistral,
  AgentProvider.Qwen,
]

class AgentModelsCatalogFactory extends Factory<
  AgentModelsCatalog,
  AgentModelsCatalogTransientParams
> {}

export const agentModelsCatalogFactory = AgentModelsCatalogFactory.define(
  ({ params, transientParams }) => {
    const availableProviders = [
      ...ALWAYS_AVAILABLE_PROVIDERS,
      ...(transientParams.flaggedProviders ?? []),
    ]
    return {
      models:
        (params.models as AgentModelEntry[] | undefined) ??
        CATALOG.map((entry) => ({
          ...entry,
          isAvailable:
            availableProviders.includes(entry.provider) && !RETIRED_MODELS.includes(entry.model),
          selfHosted: SELF_HOSTED_PROVIDERS.includes(entry.provider),
          // The default of the API: the EU, or the global endpoint for a model not served there.
          locations: supportsVertexLocations(entry.model)
            ? entry.servedOutsideEu
              ? ["global" as const]
              : ["eu" as const]
            : null,
        })),
      defaults: { ...defaultAgentModels, ...params.defaults },
      customModels: (params.customModels as AgentModelsCatalog["customModels"] | undefined) ?? [],
      selfHostedBy: params.selfHostedBy ?? null,
      speechModels: (params.speechModels as AgentModelsCatalog["speechModels"] | undefined) ?? [],
      speechCustomModels:
        (params.speechCustomModels as AgentModelsCatalog["speechCustomModels"] | undefined) ?? [],
    }
  },
)
