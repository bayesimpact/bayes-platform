import { AgentModel } from "@bayes-platform/api-contracts"
import { tool } from "ai"
import { z } from "zod"
import type { LLMConfig, SpecificProviderOptions } from "@/common/interfaces/llm-provider.interface"
import { CallOrigin } from "@/external/llm/ai-sdk/ai-sdk-llm-common"
import {
  type AISDKLLMProviderBase,
  MAX_STREAM_OUTPUT_TOKENS,
} from "@/external/llm/ai-sdk/ai-sdk-llm-provider-base"
import {
  type CapturedRequest,
  callContext,
  collect,
  configFor,
  gemini,
  installFakeFetch,
  openAiChat,
} from "@/external/llm/ai-sdk/non-regression/non-regression.harness"
import { AISDKGemmaProvider } from "@/external/llm/ai-sdk/providers/ai-sdk-gemma.provider"
import { AISDKVertex3Provider } from "@/external/llm/ai-sdk/providers/ai-sdk-vertex3.provider"
import { AiSdkModelGateway, NoRetry } from "@/external/llm/gateway"
import { ObjectSchema } from "@/external/llm/harness"

jest.mock("google-auth-library", () => ({
  GoogleAuth: jest.fn().mockImplementation(() => ({
    getClient: async () => ({ getAccessToken: async () => ({ token: "test-access-token" }) }),
  })),
}))

process.env.GOOGLE_VERTEX_PROJECT = "test-project"
process.env.VLLM_GEMMA4_26B_URL = "https://gemma.vllm.test/v1"
process.env.VLLM_GEMMA4_26B_APIKEY = "test-api-key"

/** The protected parts of a provider the gateway is built from, until step 5 makes them a profile. */
type ProviderInternals = {
  getLanguageModel: AISDKLLMProviderBase["getLanguageModel"]
  buildSpecificProviderOptions(args: { config: LLMConfig }): SpecificProviderOptions
  supportsStrictTools(): boolean
}

const SYSTEM_PROMPT = "Be brief."
const searchInput = z.object({ query: z.string() })

/** The same call through the AI SDK's agent and through our gateway. */
async function requestsOf({
  provider,
  config,
  response,
}: {
  /** Only what the spec calls: each provider is typed with its own models. */
  provider: Pick<AISDKLLMProviderBase, "streamChatResponse">
  config: LLMConfig
  response: () => Response
}): Promise<{ legacy: CapturedRequest; gateway: CapturedRequest }> {
  const fakeFetch = installFakeFetch()
  try {
    fakeFetch.respondWith(response())
    await collect(
      provider.streamChatResponse({
        additionalMetadata: {},
        messages: [
          { role: "user", content: "Hi" },
          { role: "assistant", content: "Hello, how can I help?" },
          { role: "user", content: "What are your plans?" },
        ],
        config: {
          ...config,
          systemPrompt: SYSTEM_PROMPT,
          tools: {
            searchDocs: tool({
              description: "Searches the documents",
              inputSchema: searchInput,
              execute: async () => "nothing",
            }),
          },
        },
        callContext,
      }),
    )

    fakeFetch.respondWith(response())
    const internals = provider as unknown as ProviderInternals
    const { temperature, providerOptions } = internals.buildSpecificProviderOptions({ config })
    const gateway = new AiSdkModelGateway({
      retryPolicy: new NoRetry({
        model: internals.getLanguageModel({
          config,
          callOrigin: CallOrigin.streamChatResponse_withTools,
          callContext,
        }),
        temperature,
        providerOptions,
      }),
      strictTools: internals.supportsStrictTools(),
    })
    for await (const _event of gateway.streamStep({
      system: SYSTEM_PROMPT,
      messages: [
        { role: "user", text: "Hi", attachments: [] },
        { role: "assistant", parts: [{ type: "text", text: "Hello, how can I help?" }] },
        { role: "user", text: "What are your plans?", attachments: [] },
      ],
      maxOutputTokens: MAX_STREAM_OUTPUT_TOKENS,
      tools: [
        {
          name: "searchDocs",
          description: "Searches the documents",
          inputSchema: ObjectSchema.zod(searchInput),
        },
      ],
    })) {
      // Drained for the request it sends.
    }

    const [legacy, viaGateway] = fakeFetch.requests
    if (!legacy || !viaGateway) throw new Error("Expected one request per path")
    return { legacy, gateway: viaGateway }
  } finally {
    fakeFetch.restore()
  }
}

/** The headers both paths must agree on: the user agent names the AI SDK's core, which is gone. */
const comparableHeaders = (request: CapturedRequest) => {
  const { "user-agent": _userAgent, ...headers } = request.headers
  return headers
}

/**
 * The gateway sends the model the request the AI SDK's agent sent: same URL,
 * same body (prompt, tools, settings, options), same headers. A difference
 * here is a change in what the model sees.
 */
describe("AI SDK non-regression - gateway parity", () => {
  it.each([
    {
      name: "Gemini API (Vertex 3)",
      provider: new AISDKVertex3Provider(),
      config: configFor(AgentModel.Gemini35Flash),
      response: () => gemini.streamedText(["Fine"]),
    },
    {
      name: "OpenAI chat completions (Gemma on vLLM)",
      provider: new AISDKGemmaProvider(),
      config: configFor(AgentModel.Gemma4_26B),
      response: () => openAiChat.streamedText(["Fine"]),
    },
  ])("$name: sends the same request", async ({ provider, config, response }) => {
    const { legacy, gateway } = await requestsOf({ provider, config, response })

    expect(gateway.url).toBe(legacy.url)
    expect(gateway.body).toEqual(legacy.body)
    expect(comparableHeaders(gateway)).toEqual(comparableHeaders(legacy))
  })
})
