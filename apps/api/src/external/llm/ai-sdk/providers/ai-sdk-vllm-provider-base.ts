import "../../open-telemetry-init" // !!!! first import !!!!
import { createOpenAI } from "@ai-sdk/openai"
import type { JSONSchema7, JSONSchema7Definition, LanguageModelV3 } from "@ai-sdk/provider"
import type { AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, NotImplementedException, Optional } from "@nestjs/common"
import { asSchema, type ToolSet } from "ai"
import { Agent, fetch as undiciFetch } from "undici"
import type { LLMCallContext, LLMConfig } from "@/common/interfaces/llm-provider.interface"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AppConfig } from "@/config/app-config"
import { getAgentModelKey } from "@/external/llm/agent-provider"
import type { CallOrigin } from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import { AISDKLLMProviderBase } from "@/external/llm/ai-sdk/ai-sdk-llm-provider-base"
import { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"
import {
  MODEL_ENDPOINT_RESOLVER,
  type ModelEndpointResolver,
  type ModelEndpointSettings,
} from "@/external/llm/workspace-models/model-endpoint.types"
import {
  assertModelEndpointRequestHost,
  createModelEndpointLookup,
} from "@/external/llm/workspace-models/model-endpoint-url"

/**
 * A provider whose models we host on vLLM (Gemma, MedGemma, Mistral, Qwen).
 * Each model is reached through vLLM's OpenAI-compatible API, at the server a
 * workspace or the platform sets in the backoffice, or else at the URL and API
 * key of its `VLLM_<MODEL KEY>_URL` and `VLLM_<MODEL KEY>_APIKEY` environment
 * variables.
 */
@Injectable()
export abstract class AISDKVllmProviderBase<
  Provider extends AgentProvider,
> extends AISDKLLMProviderBase<Provider> {
  /** Name shown in the traces and tags, e.g. "Gemma Provider". */
  protected abstract readonly providerName: string

  /** The dispatchers of the calls to a workspace's server, by timeouts, created on first use. */
  private readonly endpointDispatchers = new Map<"default" | "extended", Agent>()

  /**
   * The resolver is optional: a provider built with `new`, or in a test module
   * without `ModelEndpointsModule`, always uses the environment variables.
   */
  constructor(
    appConfig: AppConfig,
    @Optional()
    @Inject(MODEL_ENDPOINT_RESOLVER)
    private readonly modelEndpointResolver?: ModelEndpointResolver,
    @Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter,
  ) {
    super(appConfig, llmUsageMeter)
  }

  protected override async resolveEndpoint({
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

  /** By default every call goes through the OpenAI-compatible chat API. */
  getLanguageModel({
    config,
    endpoint,
  }: {
    config: LLMConfig
    callOrigin: CallOrigin
    endpoint?: ModelEndpointSettings
  }): LanguageModelV3 {
    return this.createOpenAiCompatibleChatModel(config, endpoint)
  }

  /**
   * The OpenAI-compatible chat model. The API key of the model goes in the
   * `Authorization: Bearer` header, which is what vLLM checks when it runs
   * with `--api-key`.
   */
  protected createOpenAiCompatibleChatModel(
    config: LLMConfig,
    endpoint?: ModelEndpointSettings,
  ): LanguageModelV3 {
    const { url, apiKey, modelName } = this.getModelSettings(config.model, endpoint)
    const fetch = this.fetchForEndpoint(config, endpoint)
    const extraBody = this.extraRequestBody(config)
    return createOpenAI({
      name: this.providerName,
      baseURL: url,
      apiKey,
      fetch: extraBody ? withExtraJsonBody(fetch, extraBody) : fetch,
    }).chat(modelName)
  }

  /**
   * Fields of vLLM's chat API that the AI SDK does not send, such as
   * `chat_template_kwargs`, added to the top of each request body. None by
   * default: a provider whose options need some overrides this.
   */
  protected extraRequestBody(_config: LLMConfig): Record<string, unknown> | undefined {
    return undefined
  }

  /**
   * The fetch of a call. To the server of the environment variables: the
   * fetch of {@link fetchFor}. To a server a workspace set, whose URL comes
   * from the backoffice: a fetch that checks the address of each connection
   * and fails on a redirect, so neither a DNS answer that changed since the
   * URL was checked nor a redirect leads the call to a private address.
   */
  protected fetchForEndpoint(
    config: LLMConfig,
    endpoint?: ModelEndpointSettings,
  ): typeof globalThis.fetch {
    if (!endpoint) return this.fetchFor(config)
    const dispatcher = this.getEndpointDispatcher(
      config.useExtendedTimeouts ? "extended" : "default",
    )
    return async (input, init) => {
      assertModelEndpointRequestHost(
        this.appConfig,
        typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
      )
      return (await undiciFetch(input as Parameters<typeof undiciFetch>[0], {
        ...(init as Parameters<typeof undiciFetch>[1]),
        redirect: "error",
        dispatcher,
      })) as unknown as Response
    }
  }

  private getEndpointDispatcher(timeouts: "default" | "extended"): Agent {
    let dispatcher = this.endpointDispatchers.get(timeouts)
    if (!dispatcher) {
      dispatcher = new Agent({
        ...(timeouts === "extended" ? this.extendedTimeoutsOptions() : {}),
        connect: { lookup: createModelEndpointLookup(this.appConfig) },
      })
      this.endpointDispatchers.set(timeouts, dispatcher)
    }
    return dispatcher
  }

  /**
   * The URL, API key and model name of a call. On a server the workspace
   * added: its URL, its key and its served name (else the model id). Without
   * a key of its own, the server gets the key of the environment only when it
   * is the server of the environment (same origin), and otherwise none, as a
   * vLLM without `--api-key` takes any. Otherwise the environment variables of
   * the model.
   */
  protected getModelSettings(
    model: string,
    endpoint?: ModelEndpointSettings,
  ): { url: string; apiKey: string; modelName: string } {
    if (!endpoint) return { ...this.getModelEnvSettings(model), modelName: model }
    return {
      url: endpoint.url,
      apiKey: endpoint.apiKey ?? this.getEnvApiKeyFor(model, endpoint.url) ?? "<not used>",
      modelName: endpoint.servedModelName ?? model,
    }
  }

  /** The API key of the environment, when `url` is on the server of the environment. */
  private getEnvApiKeyFor(model: string, url: string): string | undefined {
    const agentModelKey = getAgentModelKey(model)?.toUpperCase()
    if (!agentModelKey) return undefined
    const envUrl = this.appConfig.getRawString(`VLLM_${agentModelKey}_URL`)
    if (!envUrl || !isSameOrigin(envUrl, url)) return undefined
    return this.appConfig.getRawString(`VLLM_${agentModelKey}_APIKEY`)
  }

  protected getModelEnvSettings(model: string): { url: string; apiKey: string } {
    const agentModelKey = getAgentModelKey(model)
    if (!agentModelKey) throw new NotImplementedException(`DEV - Unknown model: ${model}`)
    const envKeyUrl = `VLLM_${agentModelKey.toUpperCase()}_URL`
    const url = this.appConfig.getRawString(envKeyUrl)
    if (!url) throw new NotImplementedException(`DEV - Missing environment variable: ${envKeyUrl}`)
    const envKeyApiKey = `VLLM_${agentModelKey.toUpperCase()}_APIKEY`
    const apiKey = this.appConfig.getRawString(envKeyApiKey)
    if (!apiKey)
      throw new NotImplementedException(`DEV - Missing environment variable: ${envKeyApiKey}`)
    return { url, apiKey }
  }

  /**
   * One line per tool, `- name: description` then its parameters, for the
   * models that read their tools in the system prompt (MedGemma).
   * Undefined when there is no tool.
   */
  protected describeToolsForPrompt(tools: ToolSet): string[] | undefined {
    const namedTools = Object.entries(tools)
    if (namedTools.length === 0) return undefined
    return namedTools.map(
      ([name, tool]) =>
        `- ${name}: ${tool.description ?? ""}\n  Parameters: ${this.inputSchemaToArgumentString(tool.inputSchema)}`,
    )
  }

  /**
   * Renders the JSON Schema of a tool input, whether the tool declares it
   * with zod or as a JSON Schema (MCP tools): the AI SDK converts both.
   */
  private inputSchemaToArgumentString(inputSchema: Parameters<typeof asSchema>[0]): string {
    const jsonSchema = asSchema(inputSchema).jsonSchema
    // A schema only available asynchronously cannot go into a synchronous prompt.
    if (typeof (jsonSchema as PromiseLike<JSONSchema7>).then === "function") return "unknown"
    return this.jsonSchemaToArgumentString(jsonSchema as JSONSchema7)
  }

  /**
   * A compact, TypeScript-like rendering of a JSON Schema, e.g.
   * `{ query: string; limit: number | null }`. In a union, the first member
   * is the intended type: the others (`null`, the lenient `string` of
   * `zNullableType`) only widen what is accepted, so only `| null` is kept.
   * A field that is not required reads `| null` too, unless it has a default.
   */
  protected jsonSchemaToArgumentString(schema: JSONSchema7Definition | undefined): string {
    if (schema === undefined || typeof schema === "boolean") return "unknown"

    if (schema.default !== undefined) {
      const { default: defaultValue, ...withoutDefault } = schema
      return `${this.jsonSchemaToArgumentString(withoutDefault)} (default: ${this.formatDefault(defaultValue)})`
    }

    const members = schema.anyOf ?? schema.oneOf
    if (members) {
      const isNull = (member: JSONSchema7Definition) =>
        typeof member === "object" && member.type === "null"
      const intended = this.jsonSchemaToArgumentString(members.find((member) => !isNull(member)))
      return members.some(isNull) ? `${intended} | null` : intended
    }

    if (Array.isArray(schema.type)) {
      const intended = this.jsonSchemaToArgumentString({
        ...schema,
        type: schema.type.find((type) => type !== "null"),
      })
      return schema.type.includes("null") ? `${intended} | null` : intended
    }

    if (schema.enum) return schema.enum.map((value) => this.formatValue(value)).join(" | ")
    if (schema.const !== undefined) return this.formatValue(schema.const)

    switch (schema.type) {
      case "string":
        return "string"
      case "number":
      case "integer":
        return "number"
      case "boolean":
        return "boolean"
      case "array": {
        const items = Array.isArray(schema.items) ? schema.items[0] : schema.items
        const inner = this.jsonSchemaToArgumentString(items)
        return /\s/.test(inner) ? `Array<${inner}>` : `${inner}[]`
      }
      case "object": {
        if (!schema.properties) return "object"
        const required = new Set(schema.required ?? [])
        const fields = Object.entries(schema.properties).map(([key, value]) => {
          const rendered = this.jsonSchemaToArgumentString(value)
          const hasDefault = typeof value === "object" && value.default !== undefined
          const nullable =
            !required.has(key) && !hasDefault && !rendered.endsWith("| null") ? " | null" : ""
          return `${key}: ${rendered}${nullable}`
        })
        return `{ ${fields.join("; ")} }`
      }
      default:
        return "unknown"
    }
  }

  private formatValue(value: unknown): string {
    return typeof value === "string" ? `'${value}'` : String(value)
  }

  private formatDefault(value: unknown): string {
    if (typeof value === "string") return `'${value.replace(/'/g, "\\'")}'`
    if (typeof value === "object" && value !== null) return JSON.stringify(value)
    return String(value)
  }
}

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
