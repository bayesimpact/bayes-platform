import type { LanguageModelV3 } from "@ai-sdk/provider"
import { AgentModel, AgentProvider } from "@bayes-platform/api-contracts"
import { z } from "zod"
import type { LLMChatMessage, LLMConfig } from "@/common/interfaces/llm-provider.interface"
import type { SpecificProviderOptions } from "@/external/llm/ai-sdk/ai-sdk-llm-builders"
import {
  AISDKLLMModelMgmt,
  defineModelOptions,
  type ModelInfos,
  type ModelOptions,
} from "@/external/llm/ai-sdk/ai-sdk-llm-model-mgmt"

const mockConfig: LLMConfig = {
  model: AgentModel._Mock,
  modelOptions: { temperature: 0 },
  systemPrompt: "",
  serviceTier: undefined,
}

class TestModelMgmt extends AISDKLLMModelMgmt<AgentProvider._Mock> {
  protected readonly modelInfos: Record<AgentModel._Mock, ModelInfos> = {
    [AgentModel._Mock]: {},
  }
  protected readonly modelOptions: Record<AgentModel._Mock, ModelOptions> = {
    [AgentModel._Mock]: defineModelOptions(z.object({ temperature: z.number() }), {
      temperature: 0,
    }),
  }

  constructor(private readonly model?: LanguageModelV3) {
    super()
  }

  getAgentProvider(): AgentProvider._Mock {
    return AgentProvider._Mock
  }
  getLanguageModel(): LanguageModelV3 {
    if (!this.model) throw new Error("TestModelMgmt was built without a model")
    return this.model
  }

  structuredOutputMessageFor(message: LLMChatMessage): LLMChatMessage {
    return this.applySpecificToStructuredOutputMessage({ message, config: mockConfig })
  }
  specificProviderOptionsFor(config: LLMConfig): SpecificProviderOptions {
    return this.buildSpecificProviderOptions({ config })
  }
}

/** A model that takes no temperature, and options of its own. */
class TestModelMgmtWithoutTemperature extends TestModelMgmt {
  protected readonly modelOptions: Record<AgentModel._Mock, ModelOptions> = {
    [AgentModel._Mock]: defineModelOptions(
      z.object({
        providerOptions: z.object({
          vertex: z.object({ thinkingBudget: z.number(), includeThoughts: z.boolean() }),
        }),
      }),
      { providerOptions: { vertex: { thinkingBudget: 0, includeThoughts: true } } },
    ),
  }
}

/** Applies call settings the model's schema rejects, whatever the call's options. */
class TestModelMgmtWithInvalidConfig extends TestModelMgmt {
  protected applyConfigToModelOptions(): SpecificProviderOptions {
    return { temperature: "hot" } as unknown as SpecificProviderOptions
  }
}

describe("AISDKLLMModelMgmt", () => {
  describe("buildSpecificProviderOptions", () => {
    it("holds the model's default options when the call sets none", () => {
      const { modelOptions: _modelOptions, ...configWithoutOptions } = mockConfig

      expect(new TestModelMgmt().specificProviderOptionsFor(configWithoutOptions)).toEqual({
        temperature: 0,
      })
    })

    it("holds the options of the call over the model's defaults", () => {
      expect(
        new TestModelMgmt().specificProviderOptionsFor({
          ...mockConfig,
          modelOptions: { temperature: 0.4 },
        }),
      ).toEqual({ temperature: 0.4 })
    })

    it("merges the options of the call into the defaults, and drops what the model does not take", () => {
      const specificOptions = new TestModelMgmtWithoutTemperature().specificProviderOptionsFor({
        ...mockConfig,
        modelOptions: { temperature: 0.4, providerOptions: { vertex: { thinkingBudget: 512 } } },
      })

      expect(specificOptions).toEqual({
        providerOptions: { vertex: { thinkingBudget: 512, includeThoughts: true } },
      })
      expect(specificOptions).not.toHaveProperty("temperature")
    })

    it("falls back to the model's defaults when the options of the call do not fit", () => {
      expect(
        new TestModelMgmt().specificProviderOptionsFor({
          ...mockConfig,
          modelOptions: { temperature: "hot" },
        }),
      ).toEqual({ temperature: 0 })
    })

    it("rejects call settings that do not fit the model's schema", () => {
      expect(() =>
        new TestModelMgmtWithInvalidConfig().specificProviderOptionsFor(mockConfig),
      ).toThrow()
    })

    it("rejects a model the provider does not serve", () => {
      expect(() =>
        new TestModelMgmt().specificProviderOptionsFor({ ...mockConfig, model: "unknown-model" }),
      ).toThrow()
    })
  })

  describe("structured output hooks", () => {
    const modelMgmt = new TestModelMgmt()

    it("keeps the message as is by default", () => {
      const message: LLMChatMessage = { role: "user", content: "Give it a title." }
      expect(modelMgmt.structuredOutputMessageFor(message)).toBe(message)
    })
  })
})
