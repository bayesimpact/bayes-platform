import { AgentModel, AgentModelToAgentProvider, AgentProvider } from "@bayes-platform/api-contracts"
import { afterAll, beforeAll } from "@jest/globals"
import { BatchSpanProcessor, ConsoleSpanExporter } from "@opentelemetry/sdk-trace-base"
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node"
import { AppConfig } from "@/config/app-config"
import { getAgentModelKey } from "@/external/llm/agent-provider"
import { configFor } from "@/external/llm/ai-sdk/non-regression/non-regression.harness"
import { AISDKGemmaProvider } from "@/external/llm/ai-sdk/providers/ai-sdk-gemma.provider"
import { ProviderSpecs } from "@/external/llm/ai-sdk/providers/provider-specs"
import { gcpCredentialsCheck } from "@/external/llm/ai-sdk/providers/spec-gcp-tools"
import { sdk } from "@/external/llm/open-telemetry-init"

const testModels = Object.values(AgentModel)
  .filter((am) => AgentModelToAgentProvider[am] === AgentProvider.Gemma)
  .map((m) => ({
    name: getAgentModelKey(m),
    model: m,
  }))

if (process.env.IS_TEST === "true" && process.env.GEMMA_TEST === "true") {
  describe("AISDKGemmaProvider", () => {
    jest.setTimeout(600_000)
    const traceProvider = new NodeTracerProvider({
      spanProcessors: [new BatchSpanProcessor(new ConsoleSpanExporter())],
    })
    let provider: AISDKGemmaProvider
    beforeAll(async () => {
      const conf = process.env.GOOGLE_APPLICATION_CREDENTIALS
      if (!conf) return
      provider = new AISDKGemmaProvider(AppConfig.fromEnvironment())
      traceProvider.register()
    })
    afterAll(async () => {
      await traceProvider.forceFlush()
      await traceProvider.shutdown()
      await sdk.shutdown()
    })
    it("gcpCredentialsCheck", async () => {
      const check = await gcpCredentialsCheck()
      expect(check).toBeTruthy()
    })

    it.each(testModels)("generateText - $name", async ({ model }) => {
      await ProviderSpecs.testGenerateText({ provider, model })
    })

    it.each(testModels)("generateStructuredOutput -pdf - $name", async ({ model }) => {
      await ProviderSpecs.testGenerateStructuredOutputFromPdf({ provider, model })
    })

    it.each(testModels)("generateStructuredOutput -jpg - $name", async ({ model }) => {
      await ProviderSpecs.testGenerateStructuredOutputFromMathematicalJpg({ provider, model })
    })

    it.each(testModels)("generateStructuredOutput -png - $name", async ({ model }) => {
      await ProviderSpecs.testGenerateStructuredOutputFromXRayPng_FR({ provider, model })
    })

    it.each(testModels)("generateStructuredOutput -png (low res) - $name", async ({ model }) => {
      await ProviderSpecs.testGenerateStructuredOutputFromXRayLowPng_FR({ provider, model })
    })

    it.each(testModels)("streamChatResponse - $name", async ({ model }) => {
      await ProviderSpecs.testStreamChatResponse({ provider, model })
    })

    it.each(testModels)("streamChatResponse with tools - $name", async ({ model }) => {
      await ProviderSpecs.testStreamChatResponseWithTools({
        provider,
        model,
        advancedExpectation: true,
      })
    })

    it.each(testModels)("streamChatResponse with tools - BIS - $name", async ({ model }) => {
      await ProviderSpecs.testStreamChatResponseWithToolsBis({
        provider,
        model,
        advancedExpectation: true,
      })
    })

    it.each(testModels)("streamChatResponse with tools - TER - $name", async ({ model }) => {
      await ProviderSpecs.testStreamChatResponseWithToolsTer({
        provider,
        model,
        advancedExpectation: true,
      })
    })

    it.each(testModels)("streamChatResponse with multiple tools - $name", async ({ model }) => {
      await ProviderSpecs.testStreamChatResponseWithMultipleTools({
        provider,
        model,
        advancedExpectation: true,
      })
    })
  })
} else {
  describe.skip("AISDKGemmaProvider", () => {
    it.each(
      testModels,
    )("skipped (requires process.env.IS_TEST=true and process.env.GEMMA_TEST=true)", () => {})
  })
}

class TestAISDKGemmaProvider extends AISDKGemmaProvider {
  readStructuredOutputFor(text: string): Record<string, unknown> {
    return this.readStructuredOutput({
      text,
      get output(): Record<string, unknown> {
        throw new Error("the AI SDK output must not be read")
      },
    })
  }
}

describe("AISDKGemmaProvider.readStructuredOutput", () => {
  it("reads the object from the text, ignoring the output the AI SDK parsed", () => {
    const provider = new TestAISDKGemmaProvider(AppConfig.fromEnvironment())

    expect(provider.readStructuredOutputFor('```json\n{"title":"Pricing"}\n```')).toEqual({
      title: "Pricing",
    })
  })
})

describe("AISDKGemmaProvider.getModelMetadata", () => {
  const provider = new AISDKGemmaProvider(AppConfig.fromEnvironment())

  it("tags the call with thinking off by default", () => {
    expect(provider.getModelMetadata(configFor(AgentModel.Gemma4_26B)).thinkingLevel).toBe("NONE")
  })

  it("tags the call with the thinking level the agent set", () => {
    const metadata = provider.getModelMetadata(
      configFor(AgentModel.Gemma4_31B, {
        modelOptions: { providerOptions: { gemma: { thinkingLevel: "on" } } },
      }),
    )
    expect(metadata.thinkingLevel).toBe("ON")
  })
})
