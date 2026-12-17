import { createVertex } from "@ai-sdk/google-vertex"
import type { LanguageModelV3 } from "@ai-sdk/provider"
import {
  type AgentModelOf,
  type AgentProvider,
  VERTEX_LOCATIONS,
  type VertexLocation,
} from "@bayes-platform/api-contracts"
import { z } from "zod"
import type {
  LLMCallContext,
  LLMConfig,
  ModelMetadata,
  ProviderMetadata,
  SpecificProviderOptions,
} from "@/common/interfaces/llm-provider.interface"
import {
  defineModelOptions,
  type ModelCall,
  type ModelInfos,
  type ModelOptions,
  type ModelProfile,
  type ProfileModel,
} from "@/external/llm/ai-sdk/model-profile"
import { ProviderFetch } from "@/external/llm/ai-sdk/provider-fetch"
import {
  defaultVertexLocations,
  pickVertexLocation,
  type VertexLocationResolver,
} from "@/external/llm/workspace-models/vertex-location"

export type GeminiAgentProvider = AgentProvider.Vertex3 | AgentProvider.Vertex4

type VertexThinkingLevel = "minimal" | "low" | "medium" | "high"

/** Every thinking level of Gemini 3.x. */
export const GEMINI_THINKING_LEVELS: [VertexThinkingLevel, ...VertexThinkingLevel[]] = [
  "minimal",
  "low",
  "medium",
  "high",
]

/** What a Gemini model takes: a temperature or not, and its thinking levels. */
export type GeminiModel = {
  canSetTemperature: boolean
  defaultLevel: VertexThinkingLevel
  levels: [VertexThinkingLevel, ...VertexThinkingLevel[]]
  infos: ModelInfos
}

type VertexOptions = {
  sharedRequestType?: "priority" | "flex"
  thinkingConfig: { thinkingLevel: VertexThinkingLevel; includeThoughts: boolean }
  /** The zone the agent picked. Read by the profile to route the call, never sent to Google. */
  location?: VertexLocation
}

/** A call refused because the workspace no longer allows a zone the agent picked. */
export class VertexLocationNotAllowedError extends Error {}

function geminiModelOptions({
  canSetTemperature,
  defaultLevel,
  levels,
}: GeminiModel): ModelOptions {
  const vertexSchema = z.object({
    sharedRequestType: z.enum(["priority", "flex"]).optional(),
    thinkingConfig: z.object({ thinkingLevel: z.enum(levels), includeThoughts: z.boolean() }),
    location: z.enum(VERTEX_LOCATIONS).optional(),
  })
  const vertex: VertexOptions = {
    thinkingConfig: { thinkingLevel: defaultLevel, includeThoughts: true },
  }
  return canSetTemperature
    ? defineModelOptions(
        z.object({
          temperature: z.number().min(0).max(2),
          providerOptions: z.object({ vertex: vertexSchema }),
        }),
        { temperature: 1, providerOptions: { vertex } },
      )
    : defineModelOptions(z.object({ providerOptions: z.object({ vertex: vertexSchema }) }), {
        providerOptions: { vertex },
      })
}

/** The zone the config asks for: the agent's pick, set again by `resolveConfig`. */
function requestedLocation(config: LLMConfig): VertexLocation | undefined {
  return (config.modelOptions?.providerOptions as { vertex?: Partial<VertexOptions> } | undefined)
    ?.vertex?.location
}

/**
 * Gemini 3.x and 4 on Vertex AI, in the zone the workspace allows: one Vertex
 * client per zone, and one more per zone for the long calls. Gemini enforces
 * the schema of tool arguments (strict tools).
 */
export class GeminiProfile<Provider extends GeminiAgentProvider> implements ModelProfile<Provider> {
  readonly models: Record<AgentModelOf<Provider>, ProfileModel>
  readonly strictTools = true
  /** Gemini 3.x runs internal calls on its default temperature. */
  readonly internalCallModelOptions = {}

  private readonly fetch = new ProviderFetch()
  private readonly vertexProject = process.env.GOOGLE_VERTEX_PROJECT || "caseai-connect"
  private readonly clients: Record<VertexLocation, ReturnType<typeof createVertex>>
  private readonly clientsWithExtendedTimeouts: Record<
    VertexLocation,
    ReturnType<typeof createVertex>
  >

  /**
   * The resolver is optional: a profile built without it (a test, a module
   * without `WorkspaceModelsModule`) runs each model in the zones of the code's default.
   */
  constructor(
    readonly agentProvider: Provider,
    private readonly geminiModels: Record<AgentModelOf<Provider>, GeminiModel>,
    private readonly vertexLocationResolver?: VertexLocationResolver,
  ) {
    this.models = Object.fromEntries(
      Object.entries<GeminiModel>(geminiModels).map(([agentModel, geminiModel]) => [
        agentModel,
        { options: geminiModelOptions(geminiModel), infos: geminiModel.infos },
      ]),
    ) as Record<AgentModelOf<Provider>, ProfileModel>
    const client = (location: VertexLocation, fetch?: typeof globalThis.fetch) =>
      createVertex({ project: this.vertexProject, location, ...(fetch ? { fetch } : {}) })
    // Default clients rely on the default fetch timeouts. One client per
    // zone and mode, so each keeps its access token cached.
    this.clients = { eu: client("eu"), us: client("us"), global: client("global") }
    this.clientsWithExtendedTimeouts = {
      eu: client("eu", this.fetch.extendedTimeouts),
      us: client("us", this.fetch.extendedTimeouts),
      global: client("global", this.fetch.extendedTimeouts),
    }
  }

  languageModel({ config }: ModelCall): LanguageModelV3 {
    const location = this.locationOf(config)
    const clients = config.useExtendedTimeouts ? this.clientsWithExtendedTimeouts : this.clients
    return clients[location](config.model)
  }

  /**
   * Settles the zone of the call from the zones the workspace allows (the code's default when it
   * never chose). Without a pick, the call runs in the most protective one. A pick the workspace no
   * longer allows falls back to a zone at least as protective, or the call fails: it never runs
   * in a zone less protective than the agent picked.
   */
  async resolveConfig({
    config,
    callContext,
  }: {
    config: LLMConfig
    callContext: LLMCallContext
  }): Promise<LLMConfig> {
    const allowed =
      (await this.vertexLocationResolver?.getVertexLocations({
        projectId: callContext.projectId,
        model: config.model,
      })) ?? this.defaultLocations(config.model)
    const requested = requestedLocation(config)
    const location = pickVertexLocation({ requested, allowed })
    if (!location)
      throw new VertexLocationNotAllowedError(
        `Zone ${requested} of model ${config.model} is no longer allowed in this workspace (allowed: ${allowed.join(", ")})`,
      )
    const modelOptions = config.modelOptions ?? {}
    const providerOptions = (modelOptions.providerOptions ?? {}) as Record<string, unknown>
    const vertex = (providerOptions.vertex ?? {}) as Record<string, unknown>
    return {
      ...config,
      modelOptions: {
        ...modelOptions,
        providerOptions: { ...providerOptions, vertex: { ...vertex, location } },
      },
    } as LLMConfig
  }

  /** The service tier comes from the call, and the zone picks the endpoint: Google never receives it. */
  applyCallSettings({
    config,
    values,
  }: {
    config: LLMConfig
    values: SpecificProviderOptions
  }): SpecificProviderOptions {
    const { vertex } = values.providerOptions as { vertex: VertexOptions }
    const { sharedRequestType: _storedTier, location: _location, ...vertexWithoutTier } = vertex
    return {
      ...values,
      providerOptions: {
        vertex: config.serviceTier
          ? { ...vertexWithoutTier, sharedRequestType: config.serviceTier }
          : vertexWithoutTier,
      },
    }
  }

  providerMetadata(): Omit<ProviderMetadata, "name"> {
    return { project: this.vertexProject }
  }

  modelMetadata({ config }: { config: LLMConfig }): Omit<ModelMetadata, "name"> {
    return {
      location: this.locationOf(config),
      thinkingLevel: this.thinkingLevelTag(config).toUpperCase(),
      serviceTier: config.serviceTier?.toUpperCase(),
    }
  }

  /** The zones the code allows for a model when the workspace never chose. */
  private defaultLocations(model: string): VertexLocation[] {
    const geminiModel = this.geminiModels[model as AgentModelOf<Provider>]
    return defaultVertexLocations({ servedOutsideEu: geminiModel?.infos.servedOutsideEu === true })
  }

  /** The zone of a resolved config, or the default one of a config `resolveConfig` never saw. */
  private locationOf(config: LLMConfig): VertexLocation {
    return requestedLocation(config) ?? this.defaultLocations(config.model)[0] ?? "eu"
  }

  private thinkingLevelTag(config: LLMConfig): string {
    const stored = (
      config.modelOptions?.providerOptions as { vertex?: Partial<VertexOptions> } | undefined
    )?.vertex?.thinkingConfig?.thinkingLevel
    return stored ?? this.geminiModels[config.model as AgentModelOf<Provider>].defaultLevel
  }
}
