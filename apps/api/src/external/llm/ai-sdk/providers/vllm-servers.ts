import "../../open-telemetry-init" // !!!! first import !!!!
import { createOpenAI } from "@ai-sdk/openai"
import type { LanguageModelV3 } from "@ai-sdk/provider"
import { NotImplementedException } from "@nestjs/common"
import { Agent, fetch as undiciFetch } from "undici"
import type { LLMCallContext, LLMConfig } from "@/common/interfaces/llm-provider.interface"
import { getAgentModelKey } from "@/external/llm/agent-provider"
import { extendedTimeoutsOptions, ProviderFetch } from "@/external/llm/ai-sdk/provider-fetch"
import type {
  ModelEndpointResolver,
  ModelEndpointSettings,
} from "@/external/llm/workspace-models/model-endpoint.types"
import {
  assertModelEndpointRequestHost,
  modelEndpointLookup,
} from "@/external/llm/workspace-models/model-endpoint-url"

function isSameOrigin(firstUrl: string, secondUrl: string): boolean {
  try {
    return new URL(firstUrl).origin === new URL(secondUrl).origin
  } catch {
    return false
  }
}

/** A fetch that adds `extraBody` to the top of each JSON request body. */
export function withExtraJsonBody(
  fetch: typeof globalThis.fetch,
  extraBody: Record<string, unknown>,
): typeof globalThis.fetch {
  return (input, init) => {
    if (typeof init?.body !== "string") return fetch(input, init)
    const body = JSON.parse(init.body) as Record<string, unknown>
    return fetch(input, { ...init, body: JSON.stringify({ ...body, ...extraBody }) })
  }
}

/**
 * The vLLM servers of the models we host (Gemma, MedGemma, Mistral, Qwen).
 * Each model is reached through vLLM's OpenAI-compatible API, at the server a
 * workspace or the platform sets in the backoffice, or else at the URL and API
 * key of its `VLLM_<MODEL KEY>_URL` and `VLLM_<MODEL KEY>_APIKEY` environment
 * variables.
 */
export class VllmServers {
  private readonly fetch = new ProviderFetch()
  /** The dispatchers of the calls to a workspace's server, by timeouts, created on first use. */
  private readonly endpointDispatchers = new Map<"default" | "extended", Agent>()

  /**
   * The resolver is optional: a profile built without it (a test, a module
   * without `ModelEndpointsModule`) always uses the environment variables.
   */
  constructor(
    /** Name shown in the traces and tags, e.g. "Gemma Provider". */
    readonly providerName: string,
    private readonly modelEndpointResolver?: ModelEndpointResolver,
  ) {}

  async resolveEndpoint({
    config,
    callContext,
  }: {
    config: LLMConfig
    callContext: LLMCallContext
  }): Promise<ModelEndpointSettings | undefined> {
    if (!this.modelEndpointResolver) return undefined
    const endpoint = await this.modelEndpointResolver.resolveEndpoint({
      callContext,
      model: config.model,
    })
    return endpoint ?? undefined
  }

  /**
   * The OpenAI-compatible chat model. The API key of the model goes in the
   * `Authorization: Bearer` header, which is what vLLM checks when it runs
   * with `--api-key`. `extraBody` holds the fields of vLLM's chat API the AI
   * SDK does not send, such as `chat_template_kwargs`.
   */
  chatModel(
    config: LLMConfig,
    endpoint?: ModelEndpointSettings,
    extraBody?: Record<string, unknown>,
  ): LanguageModelV3 {
    const { url, apiKey, modelName } = this.modelSettings(config.model, endpoint)
    const fetch = this.fetchFor(config, endpoint)
    return createOpenAI({
      name: this.providerName,
      baseURL: url,
      apiKey,
      fetch: extraBody ? withExtraJsonBody(fetch, extraBody) : fetch,
    }).chat(modelName)
  }

  /**
   * The fetch of a call. To the server of the environment variables: the
   * fetch of {@link ProviderFetch}. To a server a workspace set, whose URL
   * comes from the backoffice: a fetch that checks the address of each
   * connection and fails on a redirect, so neither a DNS answer that changed
   * since the URL was checked nor a redirect leads the call to a private address.
   */
  fetchFor(config: LLMConfig, endpoint?: ModelEndpointSettings): typeof globalThis.fetch {
    if (!endpoint) return this.fetch.for(config)
    const dispatcher = this.getEndpointDispatcher(
      config.useExtendedTimeouts ? "extended" : "default",
    )
    return async (input, init) => {
      assertModelEndpointRequestHost(
        typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
      )
      return (await undiciFetch(input as Parameters<typeof undiciFetch>[0], {
        ...(init as Parameters<typeof undiciFetch>[1]),
        redirect: "error",
        dispatcher,
      })) as unknown as Response
    }
  }

  /**
   * The URL, API key and model name of a call. On a server the workspace
   * added: its URL, its key and its served name (else the model id). Without
   * a key of its own, the server gets the key of the environment only when it
   * is the server of the environment (same origin), and otherwise none, as a
   * vLLM without `--api-key` takes any. Otherwise the environment variables of
   * the model.
   */
  modelSettings(
    model: string,
    endpoint?: ModelEndpointSettings,
  ): { url: string; apiKey: string; modelName: string } {
    if (!endpoint) return { ...this.modelEnvSettings(model), modelName: model }
    return {
      url: endpoint.url,
      apiKey: endpoint.apiKey ?? this.envApiKeyFor(model, endpoint.url) ?? "<not used>",
      modelName: endpoint.servedModelName ?? model,
    }
  }

  modelEnvSettings(model: string): { url: string; apiKey: string } {
    const agentModelKey = getAgentModelKey(model)
    if (!agentModelKey) throw new NotImplementedException(`DEV - Unknown model: ${model}`)
    const envKeyUrl = `VLLM_${agentModelKey.toUpperCase()}_URL`
    const url = process.env[envKeyUrl]
    if (!url) throw new NotImplementedException(`DEV - Missing environment variable: ${envKeyUrl}`)
    const envKeyApiKey = `VLLM_${agentModelKey.toUpperCase()}_APIKEY`
    const apiKey = process.env[envKeyApiKey]
    if (!apiKey)
      throw new NotImplementedException(`DEV - Missing environment variable: ${envKeyApiKey}`)
    return { url, apiKey }
  }

  /** The API key of the environment, when `url` is on the server of the environment. */
  private envApiKeyFor(model: string, url: string): string | undefined {
    const agentModelKey = getAgentModelKey(model)?.toUpperCase()
    if (!agentModelKey) return undefined
    const envUrl = process.env[`VLLM_${agentModelKey}_URL`]
    if (!envUrl || !isSameOrigin(envUrl, url)) return undefined
    return process.env[`VLLM_${agentModelKey}_APIKEY`]
  }

  private getEndpointDispatcher(timeouts: "default" | "extended"): Agent {
    let dispatcher = this.endpointDispatchers.get(timeouts)
    if (!dispatcher) {
      dispatcher = new Agent({
        ...(timeouts === "extended" ? extendedTimeoutsOptions() : {}),
        connect: { lookup: modelEndpointLookup },
      })
      this.endpointDispatchers.set(timeouts, dispatcher)
    }
    return dispatcher
  }
}
