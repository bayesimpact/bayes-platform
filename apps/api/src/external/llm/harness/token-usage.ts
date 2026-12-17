/**
 * The tokens one call to the model consumed, split by kind. A count is
 * undefined when the provider does not report it.
 *
 * It has the fields of the AI SDK's `LanguageModelUsage`, so a usage the AI
 * SDK reports can be passed as is.
 */
export type TokenUsage = {
  /** All the input tokens, cached ones included. */
  inputTokens: number | undefined
  inputTokenDetails: {
    noCacheTokens: number | undefined
    cacheReadTokens: number | undefined
    cacheWriteTokens: number | undefined
  }
  /** All the output tokens, reasoning included. */
  outputTokens: number | undefined
  outputTokenDetails: {
    textTokens: number | undefined
    reasoningTokens: number | undefined
  }
  totalTokens: number | undefined
}

const NO_TOKEN_USAGE: TokenUsage = {
  inputTokens: undefined,
  inputTokenDetails: {
    noCacheTokens: undefined,
    cacheReadTokens: undefined,
    cacheWriteTokens: undefined,
  },
  outputTokens: undefined,
  outputTokenDetails: { textTokens: undefined, reasoningTokens: undefined },
  totalTokens: undefined,
}

function addTokens(first: number | undefined, second: number | undefined): number | undefined {
  if (first === undefined && second === undefined) return undefined
  return (first ?? 0) + (second ?? 0)
}

/**
 * The usage of several calls as one: the steps of a turn, each of which is one
 * call to the model. A count stays undefined only when no call reports it.
 */
export function sumTokenUsage(usages: readonly TokenUsage[]): TokenUsage {
  return usages.reduce<TokenUsage>(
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
    NO_TOKEN_USAGE,
  )
}

/**
 * Whether the provider reported any token count. A step the client cut
 * halfway ends with no count: such a usage is not metered.
 */
export function hasTokenCounts(usage: TokenUsage): boolean {
  return usage.inputTokens !== undefined || usage.outputTokens !== undefined
}
