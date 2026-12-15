import type { LanguageModelUsage } from "ai"

function addTokens(first: number | undefined, second: number | undefined): number | undefined {
  if (first === undefined && second === undefined) return undefined
  return (first ?? 0) + (second ?? 0)
}

/**
 * The usage of several LLM calls as one: the steps of a streamed turn, each of
 * which is one call to the model. A count stays undefined only when no call
 * reports it.
 */
export function sumLanguageModelUsage(usages: LanguageModelUsage[]): LanguageModelUsage {
  return usages.reduce<LanguageModelUsage>(
    (total, usage) => ({
      inputTokens: addTokens(total.inputTokens, usage.inputTokens),
      inputTokenDetails: {
        noCacheTokens: addTokens(
          total.inputTokenDetails.noCacheTokens,
          usage.inputTokenDetails?.noCacheTokens,
        ),
        cacheReadTokens: addTokens(
          total.inputTokenDetails.cacheReadTokens,
          usage.inputTokenDetails?.cacheReadTokens,
        ),
        cacheWriteTokens: addTokens(
          total.inputTokenDetails.cacheWriteTokens,
          usage.inputTokenDetails?.cacheWriteTokens,
        ),
      },
      outputTokens: addTokens(total.outputTokens, usage.outputTokens),
      outputTokenDetails: {
        textTokens: addTokens(
          total.outputTokenDetails.textTokens,
          usage.outputTokenDetails?.textTokens,
        ),
        reasoningTokens: addTokens(
          total.outputTokenDetails.reasoningTokens,
          usage.outputTokenDetails?.reasoningTokens,
        ),
      },
      totalTokens: addTokens(total.totalTokens, usage.totalTokens),
    }),
    {
      inputTokens: undefined,
      inputTokenDetails: {
        noCacheTokens: undefined,
        cacheReadTokens: undefined,
        cacheWriteTokens: undefined,
      },
      outputTokens: undefined,
      outputTokenDetails: { textTokens: undefined, reasoningTokens: undefined },
      totalTokens: undefined,
    },
  )
}
