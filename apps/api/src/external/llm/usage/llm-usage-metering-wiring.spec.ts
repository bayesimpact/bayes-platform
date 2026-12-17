import type { LanguageModelV3, LanguageModelV3GenerateResult } from "@ai-sdk/provider"
import { AgentModel, AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, Module, Optional } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import { z } from "zod"
import type { LLMCallContext, LLMConfig } from "@/common/interfaces/llm-provider.interface"
import { HarnessLlmProvider } from "@/external/llm/ai-sdk/harness-llm-provider"
import { defineModelOptions } from "@/external/llm/ai-sdk/model-profile"
import { LLM_PROVIDERS, LlmModule, type LlmProviders } from "@/external/llm/llm.module"
import { LlmUsageRepository } from "./llm-usage.repository"
import { LlmUsageMeter } from "./llm-usage-meter"
import { LlmUsageMeteringModule } from "./llm-usage-metering.module"

const model: LanguageModelV3 = {
  specificationVersion: "v3",
  provider: "test-provider",
  modelId: "test-model",
  supportedUrls: {},
  doGenerate: async (): Promise<LanguageModelV3GenerateResult> => ({
    content: [{ type: "text", text: "Hi" }],
    finishReason: { unified: "stop", raw: undefined },
    usage: {
      inputTokens: { total: 120, noCache: 100, cacheRead: 20, cacheWrite: 5 },
      outputTokens: { total: 80, text: 60, reasoning: 20 },
    },
    warnings: [],
  }),
  doStream: async () => {
    throw new Error("The wiring test only generates text")
  },
}

/**
 * A provider declared as the production ones are: its constructor takes the
 * meter as an optional injected dependency and hands it to the harness with
 * its profile.
 */
@Injectable()
class WireTestProvider extends HarnessLlmProvider<AgentProvider._Mock> {
  constructor(@Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter) {
    super(
      {
        agentProvider: AgentProvider._Mock,
        models: {
          [AgentModel._Mock]: {
            options: defineModelOptions(z.object({ temperature: z.number() }), {
              temperature: 0,
            }),
            infos: {},
          },
        },
        languageModel: () => model,
      },
      llmUsageMeter,
    )
  }
}

@Module({
  imports: [LlmUsageMeteringModule],
  providers: [WireTestProvider],
})
class WireTestModule {}

async function settle(): Promise<void> {
  await new Promise((resolve) => setImmediate(resolve))
}

describe("LlmUsageMeteringModule wires the meter into the providers", () => {
  it("injects the meter into a provider that takes it in its constructor", async () => {
    const insert = jest.fn().mockResolvedValue(undefined)
    const moduleRef = await Test.createTestingModule({ imports: [WireTestModule] })
      .overrideProvider(LlmUsageRepository)
      .useValue({ insert })
      .compile()
    const provider = moduleRef.get(WireTestProvider)

    const callContext: LLMCallContext = {
      traceId: "trace-id",
      agentSessionId: "agent-session-id",
      currentTurn: 1,
      organizationId: "organization-id",
      projectId: "project-id",
      agentId: "agent-id",
      revision: 1,
      agentMessageId: "agent-message-id",
    }
    const config: LLMConfig = {
      model: AgentModel._Mock,
      modelOptions: { temperature: 0 },
      systemPrompt: "You are a helpful assistant.",
      serviceTier: undefined,
    }

    await provider.generateText({ prompt: "Hi", config, callContext, additionalMetadata: {} })
    await settle()

    expect(insert).toHaveBeenCalledTimes(1)
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "organization-id",
        agentMessageId: "agent-message-id",
        callKind: "internal",
        inputTokens: 120,
        outputTokens: 80,
      }),
    )
  })

  // Each provider takes the meter in its own constructor and must forward it
  // to `super`. Without it, the calls of
  // that provider are not metered and nothing fails.
  it("injects the meter into every provider of the LLM module", async () => {
    const moduleRef = await Test.createTestingModule({ imports: [LlmModule] })
      .overrideProvider(LlmUsageRepository)
      .useValue({ insert: jest.fn() })
      .compile()
    const providers = moduleRef.get<LlmProviders>(LLM_PROVIDERS)
    const meter = moduleRef.get(LlmUsageMeter, { strict: false })

    const providersWithoutMeter = Object.entries(providers)
      .filter(([, provider]) => Reflect.get(provider, "llmUsageMeter") !== meter)
      .map(([agentProvider]) => agentProvider)

    expect(providersWithoutMeter).toEqual([])
  })
})
