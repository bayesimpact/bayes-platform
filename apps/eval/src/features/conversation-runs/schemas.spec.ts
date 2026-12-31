import { describe, expect, it } from "vitest"
import { conversationRunFormSchema } from "./schemas"

const values = {
  weekly: null,
  versionId: crypto.randomUUID(),
  judgeModel: "judge-model",
  judgeInstructions: "",
  judgeInstructionId: null,
  description: "",
  subsetId: null,
  scope: "all" as const,
  limitedCount: 1,
  repetitions: 1,
}

describe("conversationRunFormSchema", () => {
  it("accepts all the records while the count is empty", () => {
    expect(
      conversationRunFormSchema.safeParse({ ...values, limitedCount: Number.NaN }).success,
    ).toBe(true)
  })

  it("refuses the first records with an empty count, on the count's field", () => {
    const result = conversationRunFormSchema.safeParse({
      ...values,
      scope: "limited",
      limitedCount: Number.NaN,
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([["limitedCount"]])
  })

  it("accepts a whole number of first records, and refuses a fraction or zero", () => {
    const parse = (limitedCount: number) =>
      conversationRunFormSchema.safeParse({ ...values, scope: "limited", limitedCount }).success
    expect(parse(3)).toBe(true)
    expect(parse(2.5)).toBe(false)
    expect(parse(0)).toBe(false)
  })

  it("accepts from 1 to 10 repetitions, and refuses others, on the repetitions' field", () => {
    const parse = (repetitions: number) =>
      conversationRunFormSchema.safeParse({ ...values, repetitions })
    expect(parse(1).success).toBe(true)
    expect(parse(10).success).toBe(true)
    for (const refused of [0, 11, 2.5, Number.NaN]) {
      const result = parse(refused)
      expect(result.success).toBe(false)
      expect(result.error?.issues.map((issue) => issue.path)).toEqual([["repetitions"]])
    }
  })
})
