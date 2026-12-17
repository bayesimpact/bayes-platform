import { z } from "zod"
import { ObjectSchema } from "./object-schema"
import { ScriptedModelGateway } from "./scripted-model-gateway"
import type { Tool } from "./tool"
import { ToolBox } from "./tool-box"
import { LeakedToolCallRecovery, MalformedArgumentsRepair } from "./tool-call-recovery"
import { NoopTurnTracer } from "./turn-tracer"

const trace = new NoopTurnTracer().startTurn()

function toolWith(
  name: string,
  schema: z.ZodType = z.object({ severity: z.enum(["low", "high"]) }),
) {
  const execute = jest.fn(async () => "done")
  const tool: Tool = {
    name,
    role: "roundTrip",
    description: `The ${name} tool`,
    inputSchema: ObjectSchema.zod(schema),
    execute,
  }
  return { tool, execute }
}

function dependenciesWith(script: ConstructorParameters<typeof ScriptedModelGateway>[0]) {
  const gateway = new ScriptedModelGateway(script)
  const onUsage = jest.fn()
  const log = { warn: jest.fn(), error: jest.fn() }
  return { gateway, onUsage, log }
}

describe("MalformedArgumentsRepair", () => {
  it("regenerates the broken arguments through structured output, and meters the call", async () => {
    const dependencies = dependenciesWith([{ object: { severity: "high" } }])
    const { tool } = toolWith("reportIssue")

    const repaired = await new MalformedArgumentsRepair(dependencies).repair({
      tool,
      rawInput: '{"severity": "high"',
      trace,
    })

    expect(repaired).toEqual({ severity: "high" })
    const prompt = dependencies.gateway.requests[0]?.messages[0]
    expect(prompt).toMatchObject({ role: "user" })
    expect(prompt?.role === "user" && prompt.text).toContain('Malformed call:\n{"severity": "high"')
    expect(dependencies.onUsage).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 10 }))
    expect(dependencies.log.warn).toHaveBeenCalled()
  })

  it("gives up and logs when the regeneration fails", async () => {
    const dependencies = dependenciesWith([new Error("Model unavailable")])
    const { tool } = toolWith("reportIssue")

    const repaired = await new MalformedArgumentsRepair(dependencies).repair({
      tool,
      rawInput: "{",
      trace,
    })

    expect(repaired).toBeUndefined()
    expect(dependencies.log.error).toHaveBeenCalledWith(
      expect.stringContaining('could not repair the malformed arguments of "reportIssue"'),
    )
  })
})

describe("LeakedToolCallRecovery", () => {
  const leaked = (name: string) => ({ name, raw: `<call:${name}>{severity: high}</call>` })

  it("runs the leaked call with the arguments regenerated through structured output", async () => {
    const dependencies = dependenciesWith([{ object: { severity: "high" } }])
    const { tool, execute } = toolWith("reportIssue")

    await new LeakedToolCallRecovery(dependencies).recover({
      leakedToolCalls: [leaked("reportIssue")],
      executedToolNames: new Set(),
      toolBox: new ToolBox([tool]),
      trace,
    })

    expect(execute).toHaveBeenCalledWith({ severity: "high" }, { callId: "recovered-reportIssue" })
    expect(dependencies.onUsage).toHaveBeenCalledTimes(1)
  })

  it("runs a tool without arguments without regenerating anything", async () => {
    const dependencies = dependenciesWith([])
    const { tool, execute } = toolWith("concludeHandoff", z.object({}))

    await new LeakedToolCallRecovery(dependencies).recover({
      leakedToolCalls: [leaked("concludeHandoff")],
      executedToolNames: new Set(),
      toolBox: new ToolBox([tool]),
      trace,
    })

    expect(execute).toHaveBeenCalledWith({}, { callId: "recovered-concludeHandoff" })
    expect(dependencies.gateway.requests).toHaveLength(0)
  })

  it("skips a tool that already ran in the turn", async () => {
    const dependencies = dependenciesWith([])
    const { tool, execute } = toolWith("reportIssue")

    await new LeakedToolCallRecovery(dependencies).recover({
      leakedToolCalls: [leaked("reportIssue")],
      executedToolNames: new Set(["reportIssue"]),
      toolBox: new ToolBox([tool]),
      trace,
    })

    expect(execute).not.toHaveBeenCalled()
  })

  it("logs a leaked call to an undeclared tool and moves on to the next one", async () => {
    const dependencies = dependenciesWith([{ object: { severity: "low" } }])
    const { tool, execute } = toolWith("reportIssue")

    await new LeakedToolCallRecovery(dependencies).recover({
      leakedToolCalls: [leaked("deleteAll"), leaked("reportIssue")],
      executedToolNames: new Set(),
      toolBox: new ToolBox([tool]),
      trace,
    })

    expect(dependencies.log.error).toHaveBeenCalledWith(
      expect.stringContaining('cannot recover leaked call to "deleteAll"'),
    )
    expect(execute).toHaveBeenCalledTimes(1)
  })

  it("does not run the tool when the regenerated arguments do not fit its schema", async () => {
    const dependencies = dependenciesWith([{ object: { severity: "urgent" } }])
    const { tool, execute } = toolWith("reportIssue")

    await new LeakedToolCallRecovery(dependencies).recover({
      leakedToolCalls: [leaked("reportIssue")],
      executedToolNames: new Set(),
      toolBox: new ToolBox([tool]),
      trace,
    })

    expect(execute).not.toHaveBeenCalled()
    expect(dependencies.log.error).toHaveBeenCalledWith(
      expect.stringContaining('could not recover the leaked call to "reportIssue"'),
    )
  })

  it("keeps recovering the next calls when one fails", async () => {
    const dependencies = dependenciesWith([new Error("Model unavailable"), { object: {} }])
    const first = toolWith("reportIssue")
    const second = toolWith("tagSession", z.object({ tag: z.string().optional() }))

    await new LeakedToolCallRecovery(dependencies).recover({
      leakedToolCalls: [leaked("reportIssue"), leaked("tagSession")],
      executedToolNames: new Set(),
      toolBox: new ToolBox([first.tool, second.tool]),
      trace,
    })

    expect(first.execute).not.toHaveBeenCalled()
    expect(second.execute).toHaveBeenCalledTimes(1)
  })
})
