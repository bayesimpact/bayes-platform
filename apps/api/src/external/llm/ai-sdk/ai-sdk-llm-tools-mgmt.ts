import { Logger } from "@nestjs/common"
import type { LLMCallContext, LLMConfig } from "@/common/interfaces/llm-provider.interface"
import { AISDKLLMBuilders } from "@/external/llm/ai-sdk/ai-sdk-llm-builders"
import type { TokenUsage } from "@/external/llm/harness"
import type { LlmUsageCallKind } from "@/external/llm/usage/llm-usage.entity"

export abstract class AISDKLLMToolsMgmt extends AISDKLLMBuilders {
  /** The logs of the recovery of tool calls a model wrote in its text. */
  protected readonly leakedToolCallLogger = new Logger("LeakedToolCall")
  /** The logs of the repair of tool calls whose arguments a model broke. */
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
