import { createVertex } from "@ai-sdk/google-vertex"
import {
  type AgentModel,
  type AgentModelOf,
  type AgentProvider,
  VERTEX_LOCATIONS,
  type VertexLocation,
} from "@bayes-platform/api-contracts"
import { Inject, Optional } from "@nestjs/common"
import type { LanguageModel } from "ai"
import { z } from "zod"
import type {
  LLMCallContext,
  LLMConfig,
  LLMModelOptions,
  ModelMetadata,
  ProviderMetadata,
} from "@/common/interfaces/llm-provider.interface"
import type { SpecificProviderOptions } from "@/external/llm/ai-sdk/ai-sdk-llm-builders"
import type { CallOrigin } from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import { defineModelOptions, type ModelOptions } from "@/external/llm/ai-sdk/ai-sdk-llm-model-mgmt"
import { AISDKLLMProviderBase } from "@/external/llm/ai-sdk/ai-sdk-llm-provider-base"
import {
  VERTEX_LOCATION_RESOLVER,
  type VertexLocationResolver,
} from "@/external/llm/workspace-models/vertex-location.types"
import { defaultVertexLocations } from "@/external/llm/workspace-models/workspace-models.service"

export type GeminiAgentProvider = AgentProvider.Vertex3 | AgentProvider.Vertex4
type VertexThinkingLevel = "minimal" | "low" | "medium" | "high"

export type GeminiModel = {
  canSetTemperature: boolean
  defaultLevel: VertexThinkingLevel
  levels: [VertexThinkingLevel, ...VertexThinkingLevel[]]
}

type VertexOptions = {
  sharedRequestType?: "priority" | "flex"
  thinkingConfig: { thinkingLevel: VertexThinkingLevel; includeThoughts: boolean }
  /** The zone the agent picked. Read by the provider to route the call, never sent to Google. */
  location?: VertexLocation
}

/** A call refused because the workspace no longer allows a zone the agent picked. */
export class VertexLocationNotAllowedError extends Error {}
export abstract class AISDKGeminiProviderBase<
  Provider extends GeminiAgentProvider,
> extends AISDKLLMProviderBase<Provider> {
  protected readonly thinkingLevels: [VertexThinkingLevel, ...VertexThinkingLevel[]] = [
    "minimal",
    "low",
    "medium",
    "high",
  ]

  protected abstract readonly geminiModels: Record<AgentModelOf<Provider>, GeminiModel>

  protected buildModelOptions(
    geminiModels: Record<AgentModelOf<Provider>, GeminiModel>,
  ): Record<AgentModelOf<Provider>, ModelOptions> {
    return Object.fromEntries(
      Object.entries<GeminiModel>(geminiModels).map(([agentModel, geminiModel]) => [
        agentModel,
        this.geminiModelOptions(geminiModel),
      ]),
    ) as Record<AgentModelOf<Provider>, ModelOptions>
  }

  private geminiModelOptions({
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
  protected override supportsStrictTools(): boolean {
    return true
  }
  private readonly vertexProviders: Record<VertexLocation, ReturnType<typeof createVertex>>
  private readonly vertexProvidersWithExtendedTimeouts: Record<
    VertexLocation,
    ReturnType<typeof createVertex>
  >
  private readonly vertexProject: string

  /**
   * The resolver is optional: a provider built with `new`, or in a test module without
   * `WorkspaceModelsModule`, runs each model in the zones of the code's default.
   */
  constructor(
    @Optional()
    @Inject(VERTEX_LOCATION_RESOLVER)
    private readonly vertexLocationResolver?: VertexLocationResolver,
  ) {
    super()
    this.vertexProject = process.env.GOOGLE_VERTEX_PROJECT || "caseai-connect"

    // One provider per location: models run in the zone the call resolved
    // (see `resolveConfig`), "eu" by default.
    const buildProvider = (location: VertexLocation, fetch?: typeof globalThis.fetch) =>
      createVertex({ project: this.vertexProject, location, ...(fetch ? { fetch } : {}) })

    // Default providers: rely on the AI SDK / undici default fetch timeouts.
    this.vertexProviders = {
      eu: buildProvider("eu"),
      us: buildProvider("us"),
      global: buildProvider("global"),
    }

    // Extended-timeout providers: opt-in via `config.useExtendedTimeouts` for
    // long-running calls (e.g. extraction agent runs). One client per location
    // and mode, so each keeps its access token cached.
    this.vertexProvidersWithExtendedTimeouts = {
      eu: buildProvider("eu", this.extendedTimeoutsFetch),
      us: buildProvider("us", this.extendedTimeoutsFetch),
      global: buildProvider("global", this.extendedTimeoutsFetch),
    }
  }

  /** The zones the code allows for a model when the workspace never chose. */
  private defaultLocations(model: string): VertexLocation[] {
    return defaultVertexLocations({
      servedOutsideEu: this.modelInfos[this.toProviderAgentModel(model)].servedOutsideEu === true,
    })
  }

  /** The zone the config asks for: the agent's pick, set again by `resolveConfig`. */
  private requestedLocation(config: LLMConfig): VertexLocation | undefined {
    return (config.modelOptions?.providerOptions as { vertex?: Partial<VertexOptions> } | undefined)
      ?.vertex?.location
  }

  /** The zone of a resolved config, or the default one of a config `resolveConfig` never saw. */
  private locationOf(config: LLMConfig): VertexLocation {
    return this.requestedLocation(config) ?? this.defaultLocations(config.model)[0] ?? "eu"
  }

  /**
   * Settles the zone of the call from the zones the workspace allows (the code's default when it
   * never chose). Without a pick, the call runs in the most protective one. A pick the workspace no
   * longer allows falls back to a zone at least as protective, or the call fails: it never runs
   * in a zone less protective than the agent picked.
   */
  protected override async resolveConfig({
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
    const requested = this.requestedLocation(config)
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

  getLanguageModel({ config }: { config: LLMConfig; callOrigin: CallOrigin }): LanguageModel {
    const location = this.locationOf(config)
    const provider = config.useExtendedTimeouts
      ? this.vertexProvidersWithExtendedTimeouts[location]
      : this.vertexProviders[location]
    return provider(config.model)
  }

  protected override applyConfigToModelOptions({
    config,
    values,
  }: {
    config: LLMConfig
    values: SpecificProviderOptions
  }): SpecificProviderOptions {
    const { vertex } = values.providerOptions as { vertex: VertexOptions }
    // The zone picks the endpoint (`getLanguageModel`): Google never receives it.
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

  private thinkingLevelTag(config: LLMConfig): string {
    const stored = (
      config.modelOptions?.providerOptions as { vertex?: Partial<VertexOptions> } | undefined
    )?.vertex?.thinkingConfig?.thinkingLevel
    return stored ?? this.geminiModels[this.toProviderAgentModel(config.model)].defaultLevel
  }

  override getInternalCallModelOptions(_agentModel: AgentModel): LLMModelOptions {
    return {}
  }

  override getProviderMetadata(): ProviderMetadata {
    return { ...super.getProviderMetadata(), project: this.vertexProject }
  }

  override getModelMetadata(config: LLMConfig): ModelMetadata {
    return {
      ...super.getModelMetadata(config),
      location: this.locationOf(config),
      thinkingLevel: this.thinkingLevelTag(config).toUpperCase(),
      serviceTier: config.serviceTier?.toUpperCase(),
    }
  }
}

/**
 * The zone a call runs in: the pick when allowed, else the most protective allowed zone that is at
 * least as protective as the pick. Undefined when there is none.
 */
export function pickVertexLocation({
  requested,
  allowed,
}: {
  requested: VertexLocation | undefined
  allowed: readonly VertexLocation[]
}): VertexLocation | undefined {
  if (requested && allowed.includes(requested)) return requested
  const rank = (location: VertexLocation) => VERTEX_LOCATIONS.indexOf(location)
  const ceiling = requested ? rank(requested) : VERTEX_LOCATIONS.length - 1
  return [...allowed]
    .sort((first, second) => rank(first) - rank(second))
    .find((location) => rank(location) <= ceiling)
}
