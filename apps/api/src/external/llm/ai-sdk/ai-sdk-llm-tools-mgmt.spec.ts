import { AgentModel } from "@bayes-platform/api-contracts"
import type { Logger } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import { tool } from "ai"
import { z } from "zod"
import type { LLMCallContext, LLMConfig } from "@/common/interfaces/llm-provider.interface"
import type { SpecificProviderOptions } from "@/external/llm/ai-sdk/ai-sdk-llm-builders"
import { AISDKLLMToolsMgmt } from "@/external/llm/ai-sdk/ai-sdk-llm-tools-mgmt"
import { AISDKMockProvider } from "@/external/llm/ai-sdk/providers/ai-sdk-mock.provider"
import type { LeakedToolCall } from "@/external/llm/harness"

const buildLoggerMock = () => ({ warn: jest.fn(), error: jest.fn() })

class TestToolsMgmt extends AISDKLLMToolsMgmt {
  readonly leakedLogger = buildLoggerMock()
  readonly malformedLogger = buildLoggerMock()
  protected readonly leakedToolCallLogger = this.leakedLogger as unknown as Logger
  protected readonly malformedToolCallLogger = this.malformedLogger as unknown as Logger

  protected buildSpecificProviderOptions({
    config,
  }: {
    config: LLMConfig
  }): SpecificProviderOptions {
    return { ...config.modelOptions }
  }

  logLeakedToolCallsFor(args: {
    originalText: string
    config?: LLMConfig
    leakedToolCalls?: LeakedToolCall[]
  }): void {
    this.logLeakedToolCalls(args)
  }
  strictToolsSupported(): boolean {
    return this.supportsStrictTools()
  }
}

const _callContext: LLMCallContext = {
  traceId: "trace-id",
  agentSessionId: "agent-session-id",
  currentTurn: 1,
  organizationId: "organization-id",
  projectId: "project-id",
  agentId: "agent-id",
  revision: 1,
}

const baseConfig: LLMConfig = {
  model: AgentModel._Mock,
  modelOptions: { temperature: 0 },
  systemPrompt: "",
  serviceTier: undefined,
}

describe("AISDKLLMToolsMgmt", () => {
  let toolsMgmt: TestToolsMgmt

  beforeEach(() => {
    toolsMgmt = new TestToolsMgmt()
  })

  describe("malformed tool call repair, through the mock provider", () => {
    /**
     * Gemma sometimes breaks the JSON of a long tool call (a quote too many).
     * The OpenAI chat provider then never emits the call: no tool result, no
     * error, an empty reply. The stream middleware emits the call with the raw
     * arguments, the repair regenerates them through structured output, and the
     * tool runs. When the repair fails, the model gets a tool error and answers.
     */
    const BROKEN_INPUT = '{"answer": "Non applicable"Non applicable", "note": "aucune"}'

    let provider: AISDKMockProvider

    beforeEach(async () => {
      const moduleRef = await Test.createTestingModule({
        providers: [AISDKMockProvider],
      }).compile()
      provider = moduleRef.get(AISDKMockProvider)
      provider.resetMock()
    })

    const callContext: LLMCallContext = {
      traceId: "trace-1",
      agentSessionId: "session-1",
      currentTurn: 1,
      organizationId: "org-1",
      agentId: "agent-1",
      revision: 1,
      projectId: "project-1",
    }

    const buildConfig = ({
      execute,
    }: {
      execute: (input: unknown) => Promise<unknown>
    }): LLMConfig =>
      ({
        model: AgentModel._Mock,
        temperature: 0,
        serviceTier: undefined,
        tools: {
          record_answer: tool({
            description: "Record the user's answer.",
            inputSchema: z.object({ answer: z.string(), note: z.string() }),
            execute: async (input) => execute(input),
          }),
        },
      }) as LLMConfig

    const streamAll = async (config: LLMConfig) => {
      let text = ""
      for await (const chunk of provider.streamChatResponse({
        additionalMetadata: {},
        messages: [{ role: "user", content: "Non applicable." }],
        config,
        callContext,
      })) {
        text += chunk
      }
      return text
    }

    it("repairs the broken arguments through structured output and runs the tool", async () => {
      const execute = jest.fn().mockResolvedValue({ ok: true })
      // Generation 1: the broken call. Generation 2: the structured-output
      // repair. Generation 3: the answer after the tool result.
      provider.addMalformedToolCallTurn("agent-1", "record_answer", BROKEN_INPUT)
      provider.addObjectTurn("agent-1", { answer: "Non applicable", note: "aucune" })
      provider.addTextTurn("agent-1", "Noted, thank you.")

      const text = await streamAll(buildConfig({ execute }))

      expect(execute).toHaveBeenCalledTimes(1)
      expect(execute).toHaveBeenCalledWith({ answer: "Non applicable", note: "aucune" })
      expect(text).toBe("Noted, thank you.")
    })

    it("tells the model when the repair fails, so it can call again", async () => {
      const execute = jest.fn().mockResolvedValue({ ok: true })
      provider.addMalformedToolCallTurn("agent-1", "record_answer", BROKEN_INPUT)
      // The repair answers with something the schema rejects.
      provider.addObjectTurn("agent-1", { wrong: true })
      provider.addToolCallTurn("agent-1", "record_answer", { answer: "Non applicable", note: "" })
      provider.addTextTurn("agent-1", "Noted.")

      const text = await streamAll(buildConfig({ execute }))

      const calls = provider.getCalls().filter((call) => call.agentId === "agent-1")
      // The generation after the failed repair carries the tool error, not an empty turn.
      expect(calls.at(2)?.prompt).toContain("record_answer")
      expect(execute).toHaveBeenCalledTimes(1)
      expect(execute).toHaveBeenCalledWith({ answer: "Non applicable", note: "" })
      expect(text).toBe("Noted.")
    })
  })

  describe("leaked tool call recovery, through the mock provider", () => {
    /**
     * Gemini models (lite especially) sometimes verbalize a tool call as
     * pseudo-XML in the TEXT channel instead of emitting a functionCall part.
     * The tool then never runs, and the sanitizer hides the tag from the user —
     * so a tool with side effects fails silently. Recovery converts the leaked
     * tag into validated arguments through structured output, then executes.
     */
    const LEAKED_CALL_TEXT =
      "Voici votre réponse, votre demande est bien prise en compte.\n\n" +
      "<call:default_api:notify_operator{severity:high," +
      "summary:Escalation requested by the user.,reference:ABC-123}/>"

    let provider: AISDKMockProvider

    beforeEach(async () => {
      const moduleRef = await Test.createTestingModule({
        providers: [AISDKMockProvider],
      }).compile()
      provider = moduleRef.get(AISDKMockProvider)
      provider.resetMock()
    })

    const callContext: LLMCallContext = {
      traceId: "trace-1",
      agentSessionId: "session-1",
      currentTurn: 1,
      organizationId: "org-1",
      agentId: "agent-1",
      revision: 1,
      projectId: "project-1",
    }

    const buildConfig = ({
      execute,
    }: {
      execute: (input: unknown) => Promise<unknown>
    }): LLMConfig =>
      ({
        model: AgentModel._Mock,
        temperature: 0,
        serviceTier: undefined,
        tools: {
          notify_operator: tool({
            description: "Notify a human operator about this conversation.",
            inputSchema: z.object({
              severity: z.enum(["low", "medium", "high"]),
              summary: z.string(),
              reference: z.string(),
            }),
            execute: async (input) => execute(input),
          }),
        },
      }) as LLMConfig

    const streamAll = async (config: LLMConfig) => {
      let text = ""
      for await (const chunk of provider.streamChatResponse({
        additionalMetadata: {},
        messages: [{ role: "user", content: "Je veux parler à quelqu'un." }],
        config,
        callContext,
      })) {
        text += chunk
      }
      return text
    }

    it("executes the tool the model verbalized in the text, with the leaked arguments", async () => {
      const execute = jest.fn().mockResolvedValue({ ok: true })
      // Generation 1: the answer carrying the leaked call. Generation 2: the
      // structured-output recovery, which the mock answers with valid input.
      provider.addTextTurn("agent-1", LEAKED_CALL_TEXT)
      provider.addObjectTurn("agent-1", {
        severity: "high",
        summary: "Escalation requested by the user.",
        reference: "ABC-123",
      })

      const text = await streamAll(buildConfig({ execute }))

      // The user never sees the leaked tag.
      expect(text).not.toContain("default_api")
      expect(text).toContain("bien prise en compte")
      // …and the tool actually ran, with the arguments the model intended.
      expect(execute).toHaveBeenCalledTimes(1)
      expect(execute).toHaveBeenCalledWith({
        severity: "high",
        summary: "Escalation requested by the user.",
        reference: "ABC-123",
      })
    })

    it("recovers the brace-terminated <function:> variant that has no closing angle bracket", async () => {
      const execute = jest.fn().mockResolvedValue({ ok: true })
      provider.addTextTurn(
        "agent-1",
        "Voici votre réponse, votre demande est bien prise en compte.\n\n" +
          "<function:default_api:notify_operator{severity:high," +
          "summary:Escalation requested by the user.,reference:ABC-123}",
      )
      provider.addObjectTurn("agent-1", {
        severity: "high",
        summary: "Escalation requested by the user.",
        reference: "ABC-123",
      })

      const text = await streamAll(buildConfig({ execute }))

      expect(text).not.toContain("default_api")
      expect(text).not.toContain("<function")
      expect(text).toContain("bien prise en compte")
      expect(execute).toHaveBeenCalledTimes(1)
      expect(execute).toHaveBeenCalledWith({
        severity: "high",
        summary: "Escalation requested by the user.",
        reference: "ABC-123",
      })
    })

    it("recovers the name-only variant", async () => {
      const execute = jest.fn().mockResolvedValue({ ok: true })
      provider.addTextTurn(
        "agent-1",
        "Voici votre réponse, votre demande est bien prise en compte.\n\n" +
          "notify_operator{severity:high," +
          "summary:Escalation requested by the user.,reference:ABC-123}",
      )
      provider.addObjectTurn("agent-1", {
        severity: "high",
        summary: "Escalation requested by the user.",
        reference: "ABC-123",
      })

      const text = await streamAll(buildConfig({ execute }))

      expect(text).not.toContain("notify_operator")
      expect(text).not.toContain("severity")
      expect(text).toContain("bien prise en compte")
      expect(execute).toHaveBeenCalledTimes(1)
      expect(execute).toHaveBeenCalledWith({
        severity: "high",
        summary: "Escalation requested by the user.",
        reference: "ABC-123",
      })
    })

    it("does not run recovery when no call leaked", async () => {
      const execute = jest.fn()
      provider.addTextTurn("agent-1", "Voici votre réponse, sans balise.")

      await streamAll(buildConfig({ execute }))

      expect(execute).not.toHaveBeenCalled()
    })
  })

  describe("logLeakedToolCalls", () => {
    const LEAKED_TEXT =
      "Your request is noted.\n\n<call:default_api:notify_operator{severity:high,summary:Escalation requested.}/>"
    const config: LLMConfig = {
      ...baseConfig,
      tools: { notify_operator: tool({ inputSchema: z.object({ severity: z.string() }) }) },
    }

    it("collects the leaked calls and logs them with the declared tools and the model", () => {
      const leakedToolCalls: LeakedToolCall[] = []

      toolsMgmt.logLeakedToolCallsFor({ originalText: LEAKED_TEXT, config, leakedToolCalls })

      expect(leakedToolCalls.map((leakedCall) => leakedCall.name)).toEqual(["notify_operator"])
      expect(toolsMgmt.leakedLogger.error).toHaveBeenCalledWith(
        expect.stringContaining(
          `["notify_operator"] (declared: ["notify_operator"], model: ${AgentModel._Mock})`,
        ),
      )
    })

    it("logs even when the caller does not collect the leaked calls", () => {
      toolsMgmt.logLeakedToolCallsFor({ originalText: LEAKED_TEXT })

      expect(toolsMgmt.leakedLogger.error).toHaveBeenCalledTimes(1)
    })

    it("stays silent when no call leaked", () => {
      const leakedToolCalls: LeakedToolCall[] = []

      toolsMgmt.logLeakedToolCallsFor({ originalText: "A plain answer.", config, leakedToolCalls })

      expect(leakedToolCalls).toEqual([])
      expect(toolsMgmt.leakedLogger.error).not.toHaveBeenCalled()
    })
  })

  describe("supportsStrictTools", () => {
    it("is off by default", () => {
      expect(toolsMgmt.strictToolsSupported()).toBe(false)
    })
  })
})
