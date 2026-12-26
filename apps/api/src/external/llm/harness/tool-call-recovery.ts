import type { LeakedToolCall } from "./leaked-tool-call-detector"
import type { ModelGateway, ObjectResult } from "./model-gateway"
import type { TokenUsage } from "./token-usage"
import type { Tool } from "./tool"
import type { ToolBox } from "./tool-box"
import type { TurnTrace } from "./turn-tracer"

/** Where the harness reports what it repaired or could not. The Nest `Logger` fits. */
export type HarnessLog = {
  warn(message: string): void
  error(message: string): void
}

/** Rewrites the arguments of a tool call that do not fit the tool's schema. */
export interface ToolInputRepair {
  /** The repaired arguments, or undefined when they could not be repaired. */
  repair(args: { tool: Tool; rawInput: string; trace: TurnTrace }): Promise<unknown | undefined>
}

type RecoveryDependencies = {
  /** A gateway on the model of the turn, without tools. */
  gateway: ModelGateway
  /** Records the usage of each call made to repair or recover (`internal` calls). */
  onUsage(usage: TokenUsage): void
  log: HarnessLog
  /** How an error reads in the log. Defaults to its message, which can quote the model's text. */
  describeError?: (error: unknown) => string
}

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

/**
 * Asks the model for a tool's arguments as a structured output, constrained
 * by the tool's schema, from a broken rendering of them. The values are
 * there, only the form is wrong: the model copies them, it invents nothing.
 */
async function regenerateInput({
  dependencies: { gateway, onUsage },
  tool,
  instruction,
  malformed,
  label,
  trace,
}: {
  dependencies: RecoveryDependencies
  tool: Tool
  instruction: string
  malformed: string
  label: Record<string, string>
  trace: TurnTrace
}): Promise<unknown> {
  const request = {
    messages: [
      {
        role: "user" as const,
        text: `${instruction}\n\nMalformed call:\n${malformed}`,
        attachments: [],
      },
    ],
  }
  const result: ObjectResult<unknown> = await trace.traceSideCall(label, request, () =>
    gateway.generateObject({ ...request, schema: tool.inputSchema }),
  )
  onUsage(result.usage)
  return result.object
}

/**
 * Repairs a tool call whose arguments are not valid JSON (Gemma breaks a
 * long form now and then: a quote too many, a comma missing). When the
 * repair fails, the error goes back to the model as the tool's result, and
 * the model can call again.
 */
export class MalformedArgumentsRepair implements ToolInputRepair {
  constructor(private readonly dependencies: RecoveryDependencies) {}

  async repair({
    tool,
    rawInput,
    trace,
  }: {
    tool: Tool
    rawInput: string
    trace: TurnTrace
  }): Promise<unknown | undefined> {
    try {
      const repaired = await regenerateInput({
        dependencies: this.dependencies,
        tool,
        instruction:
          "The arguments of a tool call are not valid JSON. Return them as valid arguments, verbatim: copy every value exactly as written, invent nothing, and drop nothing.",
        malformed: rawInput,
        label: { repairedMalformedToolCall: tool.name },
        trace,
      })
      this.dependencies.log.warn(
        `repaired the malformed arguments of "${tool.name}" through structured output`,
      )
      return repaired
    } catch (error) {
      this.dependencies.log.error(
        `could not repair the malformed arguments of "${tool.name}": ${(this.dependencies.describeError ?? errorMessage)(error)}`,
      )
      return undefined
    }
  }
}

/**
 * Runs the tool calls a model wrote in its text instead of calling them (a
 * documented Gemini failure). Without it the call is lost: the user never
 * sees the tag, and nothing ran.
 *
 * The model is not asked to call the tool again: it is the one that used the
 * wrong channel. A structured output, constrained by the tool's schema,
 * turns the leaked text into the tool's arguments, which the schema checks
 * before the tool runs.
 *
 * One attempt per tool, skipped when the tool ran during the turn. Best
 * effort: the user already has the answer, so a failure is logged and never
 * breaks the turn.
 */
export class LeakedToolCallRecovery {
  constructor(private readonly dependencies: RecoveryDependencies) {}

  async recover({
    leakedToolCalls,
    executedToolNames,
    toolBox,
    trace,
  }: {
    leakedToolCalls: readonly LeakedToolCall[]
    executedToolNames: ReadonlySet<string>
    toolBox: ToolBox
    trace: TurnTrace
  }): Promise<void> {
    // Each call is recovered on its own: one that fails must not drop the next ones.
    for (const leakedCall of leakedToolCalls) {
      if (executedToolNames.has(leakedCall.name)) continue
      try {
        await this.recoverOne({ leakedCall, toolBox, trace })
      } catch (error) {
        this.dependencies.log.error(
          `could not recover the leaked call to "${leakedCall.name}": ${(this.dependencies.describeError ?? errorMessage)(error)}`,
        )
      }
    }
  }

  private async recoverOne({
    leakedCall,
    toolBox,
    trace,
  }: {
    leakedCall: LeakedToolCall
    toolBox: ToolBox
    trace: TurnTrace
  }): Promise<void> {
    const { log } = this.dependencies
    const tool = toolBox.find(leakedCall.name)
    if (!tool) {
      log.error(
        `cannot recover leaked call to "${leakedCall.name}": tool not declared or not executable`,
      )
      return
    }
    const context = { callId: `recovered-${leakedCall.name}` }

    // A tool without arguments (a conclusion, a hand-back) has nothing to
    // regenerate: the leaked name is the whole call.
    if (tool.inputSchema.hasNoProperties) {
      await tool.execute({}, context)
      log.warn(`recovered the leaked call to "${leakedCall.name}" (no arguments) and executed it`)
      return
    }

    const input = await regenerateInput({
      dependencies: this.dependencies,
      tool,
      instruction:
        "A tool call was emitted as malformed text instead of a real tool call. Convert it into the tool's arguments, verbatim — copy every value exactly as written, invent nothing, and drop nothing.",
      malformed: leakedCall.raw,
      label: { recoveredLeakedToolCall: leakedCall.name },
      trace,
    })
    await tool.execute(input, context)
    log.warn(
      `recovered the leaked call to "${leakedCall.name}" through structured output and executed it`,
    )
  }
}
