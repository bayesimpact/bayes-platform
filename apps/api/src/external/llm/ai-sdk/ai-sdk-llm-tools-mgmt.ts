import type { LanguageModelV3 } from "@ai-sdk/provider"
import { Logger } from "@nestjs/common"
import {
  asSchema,
  generateText,
  InvalidToolInputError,
  Output,
  type StopCondition,
  stepCountIs,
  type ToolCallRepairFunction,
  type ToolSet,
} from "ai"
import type {
  LLMCallContext,
  LLMConfig,
  TelemetryMetadata,
} from "@/common/interfaces/llm-provider.interface"
import { AISDKLLMBuilders } from "@/external/llm/ai-sdk/ai-sdk-llm-builders"
import { UnfinishedToolCallTracker } from "@/external/llm/gateway/unfinished-tool-call-tracker"
import {
  type CompletedStep,
  FireAndForgetOnly,
  type LeakedToolCall,
  LeakedToolCallDetector,
  MAX_TURN_STEPS,
  TerminalToolRan,
  type TokenUsage,
} from "@/external/llm/harness"
import type { LlmUsageCallKind } from "@/external/llm/usage/llm-usage.entity"

/** What the stop policies read of an AI SDK step. */
function toCompletedStep(step: {
  text: string
  toolCalls: readonly { toolName: string }[]
}): CompletedStep {
  return { text: step.text, toolNames: step.toolCalls.map((toolCall) => toolCall.toolName) }
}

export abstract class AISDKLLMToolsMgmt extends AISDKLLMBuilders {
  /**
   * A model that VERBALIZES a tool call in the text channel instead of
   * emitting it (documented Gemini failure family) means the tool never
   * ran: the sanitizer hides the tag from the user, so without this log the
   * failure would be completely silent. Logged loudly so monitoring can
   * catch it — a tool with side effects must never fail unnoticed.
   */
  protected readonly leakedToolCallLogger = new Logger("LeakedToolCall")
  protected readonly malformedToolCallLogger = new Logger("MalformedToolCall")

  /**
   * Records the token usage of a call to the model (ADR 0033). The provider
   * base overrides it with the token meter. It is declared here because the
   * repair and the recovery of a tool call are calls to the model too.
   */
  protected meterUsage(_args: {
    callContext: LLMCallContext
    config: LLMConfig
    callKind: LlmUsageCallKind
    usage: TokenUsage
  }): void {
    // No meter at this level.
  }

  /**
   * Repairs a tool call whose arguments are not valid JSON (Gemma breaks a
   * long form now and then: a quote too many, a comma missing). The
   * arguments are regenerated through structured output, constrained by the
   * tool's schema, from the broken text: the values are there, only the
   * syntax is wrong. Returns null when the repair fails or the tool does
   * not exist: the SDK then reports the error to the model as a tool
   * result, and the model can call again.
   */
  protected buildToolCallRepair({
    model,
    config,
    callContext,
    functionId,
    telemetryMetadata,
  }: {
    model: LanguageModelV3
    config: LLMConfig
    callContext: LLMCallContext
    functionId: string
    telemetryMetadata: TelemetryMetadata
  }): ToolCallRepairFunction<ToolSet> {
    return async ({ toolCall, tools, error }) => {
      if (!InvalidToolInputError.isInstance(error)) return null
      const inputSchema = tools[toolCall.toolName]?.inputSchema
      if (inputSchema === undefined) return null
      try {
        const repaired = await this.regenerateToolInput({
          model,
          config,
          callContext,
          functionId,
          telemetryMetadata,
          inputSchema,
          instruction:
            "The arguments of a tool call are not valid JSON. Return them as valid arguments, verbatim: copy every value exactly as written, invent nothing, and drop nothing.",
          malformed: toolCall.input,
          telemetryKey: "repairedMalformedToolCall",
          toolName: toolCall.toolName,
        })
        this.malformedToolCallLogger.warn(
          `repaired the malformed arguments of "${toolCall.toolName}" through structured output`,
        )
        return { ...toolCall, input: JSON.stringify(repaired) }
      } catch (repairError) {
        this.malformedToolCallLogger.error(
          `could not repair the malformed arguments of "${toolCall.toolName}": ${repairError instanceof Error ? repairError.message : repairError}`,
        )
        return null
      }
    }
  }

  /** Structured output, constrained by the tool's schema, from a malformed rendering of the arguments. */
  private async regenerateToolInput({
    model,
    config,
    callContext,
    functionId,
    telemetryMetadata,
    inputSchema,
    instruction,
    malformed,
    telemetryKey,
    toolName,
  }: {
    model: LanguageModelV3
    config: LLMConfig
    callContext: LLMCallContext
    functionId: string
    telemetryMetadata: TelemetryMetadata
    inputSchema: NonNullable<Parameters<typeof asSchema>[0]>
    instruction: string
    malformed: string
    telemetryKey: string
    toolName: string
  }): Promise<unknown> {
    const regenerated = await generateText({
      model,
      messages: [
        {
          role: "user",
          content: `${instruction}

Malformed call:
${malformed}`,
        },
      ],
      output: Output.object({ schema: inputSchema }),
      experimental_telemetry: {
        isEnabled: true,
        functionId,
        metadata: {
          ...this.buildMetadata({ config, callContext, telemetryMetadata }),
          [telemetryKey]: toolName,
        },
      },
      ...this.buildSpecificProviderOptions({ config }),
    })
    this.meterUsage({ callContext, config, callKind: "internal", usage: regenerated.totalUsage })
    return regenerated.output
  }

  /**
   * Recovers a tool call the model VERBALIZED in the text channel instead of
   * emitting it (documented Gemini failure family). Without this, the call
   * is simply lost: the sanitizer hides the tag from the user and nothing
   * ran, which silently drops whatever the tool was meant to do.
   *
   * Recovery deliberately does NOT re-force a tool call: the model that
   * leaked is the one that would be asked again, and the whole failure mode
   * is "wrong channel". Instead it uses STRUCTURED OUTPUT (no tool channel
   * involved, arguments grammar-constrained by the schema) to convert the
   * leaked tag — which already carries the intended arguments in a
   * malformed form — into valid input, validated by the tool's own schema
   * before the tool executes.
   *
   * One attempt per tool, skipped when the tool already executed in the
   * turn. Deduplicating repeated deliveries is the destination's job (e.g.
   * the MCP server). Best-effort: the user already got their answer, so
   * failures are logged loudly and never break the stream.
   */
  protected async recoverLeakedToolCalls({
    model,
    config,
    callContext,
    functionId,
    leakedToolCalls,
    streamResult,
    telemetryMetadata,
  }: {
    model: LanguageModelV3
    config: LLMConfig
    callContext: LLMCallContext
    functionId: string
    leakedToolCalls: LeakedToolCall[]
    streamResult: {
      steps: PromiseLike<Array<{ toolResults: Array<{ toolName: string; output: unknown }> }>>
    }
    telemetryMetadata: TelemetryMetadata
  }): Promise<void> {
    if (leakedToolCalls.length === 0) return
    const tools = config.tools
    if (!tools) return

    let executedToolNames: Set<string>
    try {
      const steps = await streamResult.steps
      executedToolNames = new Set(
        steps.flatMap((step) => step.toolResults.map((toolResult) => toolResult.toolName)),
      )
    } catch (error) {
      this.leakedToolCallLogger.error(
        `leaked tool call recovery failed: ${error instanceof Error ? error.message : error}`,
      )
      return
    }

    // Each call is recovered on its own: one that fails must not drop the next ones.
    for (const leakedCall of leakedToolCalls) {
      if (executedToolNames.has(leakedCall.name)) continue
      try {
        await this.recoverLeakedToolCall({
          model,
          config,
          callContext,
          functionId,
          leakedCall,
          tools,
          telemetryMetadata,
        })
      } catch (error) {
        this.leakedToolCallLogger.error(
          `could not recover the leaked call to "${leakedCall.name}": ${error instanceof Error ? error.message : error}`,
        )
      }
    }
  }

  private async recoverLeakedToolCall({
    model,
    config,
    callContext,
    functionId,
    leakedCall,
    tools,
    telemetryMetadata,
  }: {
    model: LanguageModelV3
    config: LLMConfig
    callContext: LLMCallContext
    functionId: string
    leakedCall: LeakedToolCall
    tools: ToolSet
    telemetryMetadata: TelemetryMetadata
  }): Promise<void> {
    const tool = tools[leakedCall.name]
    if (!tool?.execute) {
      this.leakedToolCallLogger.error(
        `cannot recover leaked call to "${leakedCall.name}": tool not declared or not executable`,
      )
      return
    }

    // A tool without arguments (a conclusion, a hand-back) has nothing to
    // regenerate: the leaked name is the whole call.
    const toolJsonSchema = await asSchema(tool.inputSchema).jsonSchema
    if (Object.keys(toolJsonSchema.properties ?? {}).length === 0) {
      await tool.execute({}, { toolCallId: `recovered-${leakedCall.name}`, messages: [] })
      this.leakedToolCallLogger.warn(
        `recovered the leaked call to "${leakedCall.name}" (no arguments) and executed it`,
      )
      return
    }

    // The structured output is validated against the tool's own schema, the
    // last gate before a side effect runs: arguments that do not fit throw.
    const recoveredInput = await generateText({
      model,
      messages: [
        {
          role: "user",
          content: `A tool call was emitted as malformed text instead of a real tool call. Convert it into the tool's arguments, verbatim — copy every value exactly as written, invent nothing, and drop nothing.

Malformed call:
${leakedCall.raw}`,
        },
      ],
      output: Output.object({ schema: tool.inputSchema }),
      experimental_telemetry: {
        isEnabled: true,
        functionId,
        metadata: {
          ...this.buildMetadata({ config, callContext, telemetryMetadata }),
          recoveredLeakedToolCall: leakedCall.name,
        },
      },
      ...this.buildSpecificProviderOptions({ config }),
    })
    this.meterUsage({
      callContext,
      config,
      callKind: "internal",
      usage: recoveredInput.totalUsage,
    })

    await tool.execute(recoveredInput.output, {
      toolCallId: `recovered-${leakedCall.name}`,
      messages: [],
    })
    this.leakedToolCallLogger.warn(
      `recovered the leaked call to "${leakedCall.name}" through structured output and executed it`,
    )
  }

  private readonly leakedToolCallDetector = new LeakedToolCallDetector()

  /** The tool calls verbalized in `text`, one per tool name (see {@link LeakedToolCall}). */
  protected findLeakedToolCalls(text: string): LeakedToolCall[] {
    return this.leakedToolCallDetector.find(text)
  }

  protected logLeakedToolCalls({
    originalText,
    config,
    leakedToolCalls,
  }: {
    originalText: string
    config?: LLMConfig
    leakedToolCalls?: LeakedToolCall[]
  }): void {
    try {
      const found = this.findLeakedToolCalls(originalText)
      if (found.length === 0) return
      const leakedToolNames = found.map((leakedCall) => leakedCall.name)
      leakedToolCalls?.push(...found)
      const declaredToolNames = Object.keys(config?.tools ?? {})
      this.leakedToolCallLogger.error(
        `model verbalized tool call(s) in the text channel instead of calling them — NOT executed: ${JSON.stringify(
          leakedToolNames,
        )} (declared: ${JSON.stringify(declaredToolNames)}, model: ${config?.model})`,
      )
    } catch {
      // never let diagnostics break the generation
    }
  }
  /**
   * Skips the follow-up generation when a step only ran fire-and-forget tools
   * (their output is noise), and ends the turn once a terminal tool (a
   * hand-over) ran. Returns undefined when neither applies: the SDK then uses
   * its default, stepCountIs(20), which a list of conditions must repeat since
   * it replaces that default.
   */
  protected buildStopConditions({
    fireAndForgetToolNames,
    terminalToolNames,
  }: LLMConfig): StopCondition<ToolSet>[] | undefined {
    if (!fireAndForgetToolNames?.length && !terminalToolNames?.length) return undefined
    const stopConditions: StopCondition<ToolSet>[] = [stepCountIs(MAX_TURN_STEPS)]
    if (fireAndForgetToolNames?.length)
      stopConditions.push(this.fireAndForgetStopCondition({ fireAndForgetToolNames }))
    if (terminalToolNames?.length)
      stopConditions.push(this.terminalToolsStopCondition({ terminalToolNames }))
    return stopConditions
  }

  /** See {@link FireAndForgetOnly}. */
  protected fireAndForgetStopCondition({
    fireAndForgetToolNames,
  }: {
    fireAndForgetToolNames: string[]
  }): StopCondition<ToolSet> {
    const policy = new FireAndForgetOnly(fireAndForgetToolNames)
    return ({ steps }) => policy.shouldStop(steps.map(toCompletedStep))
  }

  /** See {@link TerminalToolRan}. */
  protected terminalToolsStopCondition({
    terminalToolNames,
  }: {
    terminalToolNames: string[]
  }): StopCondition<ToolSet> {
    const policy = new TerminalToolRan(terminalToolNames)
    return ({ steps }) => policy.shouldStop(steps.map(toCompletedStep))
  }

  /** See {@link UnfinishedToolCallTracker}. One tracker per stream. */
  protected createUnfinishedToolCallTracker(): UnfinishedToolCallTracker {
    return new UnfinishedToolCallTracker()
  }

  /**
   * Marks every tool of the set `strict: true` WITHOUT materializing it: each
   * wrapper keeps the original tool as its prototype, so a tool that exposes
   * getter-based properties keeps being re-evaluated on every generation and
   * the caller's tool objects stay untouched.
   *
   * On the ai-sdk Google/Vertex provider, a strict tool switches the request
   * to functionCallingConfig mode VALIDATED: Gemini then constrains the call
   * arguments to the declared schema (enums held even under adversarial user
   * injections — measured) while still answering with text in the same
   * generation, which neither AUTO (no validation) nor ANY (no text) offers.
   */
  protected withStrictTools(tools: ToolSet | undefined): ToolSet | undefined {
    if (!tools) return undefined
    return Object.fromEntries(
      Object.entries(tools).map(([toolName, tool]) => [
        toolName,
        Object.create(tool, { strict: { value: true, enumerable: true } }),
      ]),
    )
  }

  /**
   * Providers whose backend enforces tool argument schemas when tools are
   * marked `strict` opt in here (Vertex Gemini: mode VALIDATED).
   */
  protected supportsStrictTools(): boolean {
    return false
  }
}
