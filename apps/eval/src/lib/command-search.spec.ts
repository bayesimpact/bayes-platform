import { describe, expect, it } from "vitest"
import { matchScoreOf } from "./command-search"

describe("matchScoreOf", () => {
  it("scores 1 the names that hold every word of the search, in any order, and 0 the others", () => {
    expect(matchScoreOf(["Invoice Reader", "Billing"], "billing reader")).toBe(1)
    expect(matchScoreOf(["Invoice Reader", "Billing"], "billing writer")).toBe(0)
  })
})
