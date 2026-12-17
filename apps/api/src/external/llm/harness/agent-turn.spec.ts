import { z } from "zod"
import { AgentTurn, type TurnOutcome } from "./agent-turn"
import type { Message, ToolCall } from "./message"
import { ObjectSchema } from "./object-schema"
import { ScriptedModelGateway, type ScriptedStep } from "./scripted-model-gateway"
import { MaxSteps, type StopPolicy, stopPolicyFor } from "./stop-policy"
import type { Tool } from "./tool"
import { ToolBox } from "./tool-box"
import type { LeakedToolCallRecovery, ToolInputRepair } from "./tool-call-recovery"
import type { TurnEvent } from "./turn-event"
import type { StepTrace, TurnTrace, TurnTracer } from "./turn-tracer"

const question: Message = { role: "user", text: "What are your plans?", attachments: [] }

type SearchExecute = (input: { query: string }) => Promise<string>

function searchTool(
  execute: jest.Mock<ReturnType<SearchExecute>, Parameters<SearchExecute>> = jest.fn(
    async ({ query }) => `Found ${query}`,
  ),
) {
  const tool: Tool<{ query: string }, string> = {
    name: "searchDocs",
    role: "roundTrip",
    description: "Searches the documents",
    inputSchema: ObjectSchema.zod(z.object({ query: z.string() })),
    execute,
  }
  return { tool: tool as Tool, execute }
}

function turnWith(
  script: (ScriptedStep | Error)[],
  {
    tools = [searchTool().tool],
    stopPolicy = stopPolicyFor(new ToolBox(tools)),
    tracer,
    repair,
    leakedToolCallRecovery,
  }: {
    tools?: Tool[]
    stopPolicy?: StopPolicy
    tracer?: TurnTracer
    repair?: ToolInputRepair
    leakedToolCallRecovery?: LeakedToolCallRecovery
  } = {},
) {
  const gateway = new ScriptedModelGateway(script)
  const turn = new AgentTurn({
    gateway,
    toolBox: new ToolBox(tools),
    stopPolicy,
    tracer,
    repair,
    leakedToolCallRecovery,
    maxOutputTokens: 100,
  })
  return { gateway, turn }
}

async function runTurn(turn: AgentTurn, messages: Message[] = [question]) {
  const events: TurnEvent[] = []
  const run = turn.run({ system: "Be brief.", messages })
  for (;;) {
    const next = await run.next()
    if (next.done) return { events, outcome: next.value as TurnOutcome }
    events.push(next.value)
  }
}

/** A tracer that records what it is told, and runs each tool call as the real one does. */
function recordingTracer() {
  const record: string[] = []
  const stepTrace: StepTrace = {
    firstChunk: () => record.push("step:first-chunk"),
    end: (_result, calls) => record.push(`step:end ${calls.map((call) => call.toolName)}`),
    fail: (error) => record.push(`step:fail ${(error as Error).message}`),
  }
  const turnTrace: TurnTrace = {
    startStep: () => {
      record.push("step:start")
      return stepTrace
    },
    traceToolCall: async (call: ToolCall, run) => {
      record.push(`tool:${call.toolName}`)
      return run()
    },
    traceSideCall: (_label, _request, run) => run(),
    end: (summary) => record.push(`turn:end ${summary.text}`),
    fail: (error) => record.push(`turn:fail ${(error as Error).message}`),
  }
  const tracer: TurnTracer = { startTurn: () => turnTrace }
  return { tracer, record }
}

describe("AgentTurn", () => {
  it("answers in one step when the model calls no tool", async () => {
    const { gateway, turn } = turnWith([{ text: ["Our plans ", "start at 10 euros."] }])

    const { events, outcome } = await runTurn(turn)

    expect(events).toEqual([
      { type: "step-start", stepIndex: 0 },
      { type: "text", text: "Our plans " },
      { type: "text", text: "start at 10 euros." },
      { type: "step-end", stepIndex: 0, usage: expect.objectContaining({ inputTokens: 10 }) },
    ])
    expect(outcome.steps).toEqual([{ text: "Our plans start at 10 euros.", toolNames: [] }])
    expect(gateway.requests[0]).toMatchObject({
      system: "Be brief.",
      messages: [question],
      maxOutputTokens: 100,
      tools: [expect.objectContaining({ name: "searchDocs" })],
    })
  })

  it("runs the tool the model calls and gives it the result", async () => {
    const { tool, execute } = searchTool()
    const { gateway, turn } = turnWith(
      [
        {
          text: "Let me look.",
          toolCalls: [{ toolName: "searchDocs", input: { query: "plans" } }],
        },
        { text: "From 10 euros." },
      ],
      { tools: [tool] },
    )

    const { events, outcome } = await runTurn(turn)

    expect(execute).toHaveBeenCalledWith({ query: "plans" }, { callId: "call-1" })
    expect(events.map((event) => event.type)).toEqual([
      "step-start",
      "text",
      "tool-call",
      "tool-result",
      "step-end",
      "step-start",
      "text",
      "step-end",
    ])
    expect(gateway.requests[1]?.messages.slice(1)).toEqual([
      {
        role: "assistant",
        parts: [
          { type: "text", text: "Let me look.", providerMetadata: undefined },
          {
            type: "tool-call",
            call: { id: "call-1", toolName: "searchDocs", input: { query: "plans" } },
            providerMetadata: undefined,
          },
        ],
      },
      {
        role: "tool",
        results: [
          { callId: "call-1", toolName: "searchDocs", output: "Found plans", isError: false },
        ],
      },
    ])
    expect(outcome.executedToolNames).toEqual(new Set(["searchDocs"]))
    expect(outcome.usage.inputTokens).toBe(20)
  })

  it("reads no arguments as an empty object", async () => {
    const execute = jest.fn(async () => "done")
    const noArgumentTool: Tool = {
      name: "conclude",
      role: "roundTrip",
      description: "Concludes",
      inputSchema: ObjectSchema.zod(z.object({})),
      execute,
    }
    const { turn } = turnWith(
      [{ toolCalls: [{ toolName: "conclude", input: "" }] }, { text: "Done." }],
      {
        tools: [noArgumentTool],
      },
    )

    await runTurn(turn)

    expect(execute).toHaveBeenCalledWith({}, { callId: "call-1" })
  })

  it("gives the model the error of a tool that failed, and goes on", async () => {
    const { tool } = searchTool(
      jest.fn(async (_input: { query: string }) => Promise.reject(new Error("Index offline"))),
    )
    const { gateway, turn } = turnWith(
      [{ toolCalls: [{ toolName: "searchDocs", input: { query: "plans" } }] }, { text: "Sorry." }],
      { tools: [tool] },
    )

    const { outcome } = await runTurn(turn)

    const toolMessage = gateway.requests[1]?.messages.at(-1)
    expect(toolMessage).toEqual({
      role: "tool",
      results: [
        {
          callId: "call-1",
          toolName: "searchDocs",
          output: new Error("Index offline"),
          isError: true,
        },
      ],
    })
    expect(outcome.executedToolNames.size).toBe(0)
  })

  it("tells the model a tool it called does not exist", async () => {
    const { gateway, turn } = turnWith([
      { toolCalls: [{ toolName: "deleteAll", input: { force: true } }] },
      { text: "I cannot." },
    ])

    await runTurn(turn)

    expect(gateway.requests[1]?.messages.slice(-2)).toEqual([
      {
        role: "assistant",
        parts: [
          {
            type: "tool-call",
            call: { id: "call-1", toolName: "deleteAll", input: { force: true } },
            providerMetadata: undefined,
          },
        ],
      },
      {
        role: "tool",
        results: [
          {
            callId: "call-1",
            toolName: "deleteAll",
            output: new Error(
              "Model tried to call unavailable tool 'deleteAll'. Available tools: searchDocs.",
            ),
            isError: true,
          },
        ],
      },
    ])
  })

  describe("arguments that do not fit the tool", () => {
    const brokenCall = { toolName: "searchDocs", input: '{"query": "plans"' }

    it("runs the call with the repaired arguments", async () => {
      const { tool, execute } = searchTool()
      const repair = { repair: jest.fn(async () => ({ query: "plans" })) }
      const { turn } = turnWith([{ toolCalls: [brokenCall] }, { text: "Found." }], {
        tools: [tool],
        repair,
      })

      await runTurn(turn)

      expect(repair.repair).toHaveBeenCalledWith(
        expect.objectContaining({ tool, rawInput: '{"query": "plans"' }),
      )
      expect(execute).toHaveBeenCalledWith({ query: "plans" }, { callId: "call-1" })
    })

    it("gives the model the error when the repair fails, and replays the call with no arguments", async () => {
      const { tool, execute } = searchTool()
      const repair = { repair: jest.fn(async () => undefined) }
      const { gateway, turn } = turnWith([{ toolCalls: [brokenCall] }, { text: "Retrying." }], {
        tools: [tool],
        repair,
      })

      await runTurn(turn)

      expect(execute).not.toHaveBeenCalled()
      const [assistant, toolResults] = gateway.requests[1]?.messages.slice(-2) ?? []
      expect(assistant).toMatchObject({
        parts: [{ type: "tool-call", call: { input: {} } }],
      })
      expect(toolResults).toMatchObject({
        results: [
          {
            isError: true,
            output: expect.objectContaining({
              message: expect.stringMatching(
                /^Invalid input for tool searchDocs: JSON parsing failed/,
              ),
            }),
          },
        ],
      })
    })

    it("does not run arguments that still do not fit after the repair", async () => {
      const { tool, execute } = searchTool()
      const repair = { repair: jest.fn(async () => ({ query: 42 })) }
      const { turn } = turnWith([{ toolCalls: [brokenCall] }, { text: "Retrying." }], {
        tools: [tool],
        repair,
      })

      await runTurn(turn)

      expect(execute).not.toHaveBeenCalled()
    })
  })

  it("ends the turn when the stop policy says so", async () => {
    const { gateway, turn } = turnWith(
      [
        { toolCalls: [{ toolName: "searchDocs", input: { query: "a" } }] },
        { text: "Never asked." },
      ],
      { stopPolicy: new MaxSteps(1) },
    )

    const { outcome } = await runTurn(turn)

    expect(gateway.requests).toHaveLength(1)
    expect(outcome.steps).toHaveLength(1)
  })

  it("leaves empty text out of the replayed answer", async () => {
    const { gateway, turn } = turnWith([
      { text: "", toolCalls: [{ toolName: "searchDocs", input: { query: "a" } }] },
      { text: "Done." },
    ])

    await runTurn(turn)

    expect(gateway.requests[1]?.messages[1]).toMatchObject({
      role: "assistant",
      parts: [{ type: "tool-call" }],
    })
  })

  it("recovers the leaked tool calls once the answer is out", async () => {
    const leakedToolCalls = [{ name: "searchDocs", raw: "<call:searchDocs>" }]
    const recovery = { recover: jest.fn(async () => {}) }
    const { turn } = turnWith([{ text: "Here you go.", leakedToolCalls }], {
      leakedToolCallRecovery: recovery as unknown as LeakedToolCallRecovery,
    })

    const { outcome } = await runTurn(turn)

    expect(recovery.recover).toHaveBeenCalledWith(
      expect.objectContaining({ leakedToolCalls, executedToolNames: new Set() }),
    )
    expect(outcome.leakedToolCalls).toEqual(leakedToolCalls)
  })

  describe("trace", () => {
    it("traces each step and runs each tool call inside its trace", async () => {
      const { tracer, record } = recordingTracer()
      const { turn } = turnWith(
        [{ toolCalls: [{ toolName: "searchDocs", input: { query: "a" } }] }, { text: "Done." }],
        { tracer },
      )

      await runTurn(turn)

      expect(record).toEqual([
        "step:start",
        "step:first-chunk",
        "step:end searchDocs",
        "tool:searchDocs",
        "step:start",
        "step:first-chunk",
        "step:end ",
        "turn:end Done.",
      ])
    })

    it("fails the step and the turn when the model fails", async () => {
      const { tracer, record } = recordingTracer()
      const { turn } = turnWith([new Error("Service unavailable")], { tracer })

      await expect(runTurn(turn)).rejects.toThrow("Service unavailable")

      expect(record).toEqual([
        "step:start",
        "step:fail Service unavailable",
        "turn:fail Service unavailable",
      ])
    })

    it("ends the trace with what ended when the consumer stops reading", async () => {
      const { tracer, record } = recordingTracer()
      const { turn } = turnWith(
        [{ toolCalls: [{ toolName: "searchDocs", input: { query: "a" } }] }, { text: "Done." }],
        { tracer },
      )

      for await (const event of turn.run({ messages: [question] })) {
        if (event.type === "step-end") break
      }

      expect(record.at(-1)).toBe("turn:end ")
    })
  })
})
