import { Logger } from "@nestjs/common"
import type { LLMCallContext, LLMConfig } from "@/common/interfaces/llm-provider.interface"
import { AISDKLLMBuilders } from "@/external/llm/ai-sdk/ai-sdk-llm-builders"
import { UnfinishedToolCallTracker } from "@/external/llm/gateway/unfinished-tool-call-tracker"
import {
  type LeakedToolCall,
  LeakedToolCallDetector,
  type TokenUsage,
} from "@/external/llm/harness"
import type { LlmUsageCallKind } from "@/external/llm/usage/llm-usage.entity"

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
  /** See {@link UnfinishedToolCallTracker}. One tracker per stream. */
  protected createUnfinishedToolCallTracker(): UnfinishedToolCallTracker {
    return new UnfinishedToolCallTracker()
  }

  /**
   * Providers whose backend enforces tool argument schemas when tools are
   * marked `strict` opt in here (Vertex Gemini: mode VALIDATED). The gateway
   * then marks every tool `strict`: Gemini constrains the call arguments to
   * the declared schema while still answering with text in the same
   * generation.
   */
  protected supportsStrictTools(): boolean {
    return false
  }
}
