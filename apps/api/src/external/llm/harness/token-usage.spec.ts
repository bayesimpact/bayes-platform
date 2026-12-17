import { hasTokenCounts, sumTokenUsage, type TokenUsage } from "./token-usage"

const usage = (overrides: Partial<TokenUsage> = {}): TokenUsage => ({
  inputTokens: 120,
  inputTokenDetails: { noCacheTokens: 95, cacheReadTokens: 20, cacheWriteTokens: 5 },
  outputTokens: 80,
  outputTokenDetails: { textTokens: 60, reasoningTokens: 20 },
  totalTokens: 200,
  ...overrides,
})

describe("sumTokenUsage", () => {
  it("adds every count of the steps", () => {
    expect(sumTokenUsage([usage(), usage()])).toEqual({
      inputTokens: 240,
      inputTokenDetails: { noCacheTokens: 190, cacheReadTokens: 40, cacheWriteTokens: 10 },
      outputTokens: 160,
      outputTokenDetails: { textTokens: 120, reasoningTokens: 40 },
      totalTokens: 400,
    })
  })

  it("keeps a count undefined only when no step reports it", () => {
    const total = sumTokenUsage([
      usage({ totalTokens: undefined }),
      usage({ totalTokens: undefined, inputTokens: undefined }),
    ])
    expect(total.totalTokens).toBeUndefined()
    expect(total.inputTokens).toBe(120)
  })

  it("returns no counts for no steps", () => {
    const total = sumTokenUsage([])
    expect(total.inputTokens).toBeUndefined()
    expect(total.outputTokenDetails.reasoningTokens).toBeUndefined()
  })
})

describe("hasTokenCounts", () => {
  it("is false when the provider reported neither input nor output tokens", () => {
    expect(hasTokenCounts(usage())).toBe(true)
    expect(hasTokenCounts(usage({ inputTokens: undefined }))).toBe(true)
    expect(hasTokenCounts(usage({ inputTokens: undefined, outputTokens: undefined }))).toBe(false)
  })
})
