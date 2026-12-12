import { describe, expect, it } from "vitest"
import { thinkingLevelLabelOf, thinkingLevelOf } from "./thinking-level"

describe("thinkingLevelOf", () => {
  it("finds the thinking level under the name each provider gives it, at any depth", () => {
    expect(thinkingLevelOf({ google: { thinkingConfig: { thinkingLevel: "low" } } })).toBe("low")
    expect(thinkingLevelOf({ openai: { reasoningEffort: "high" } })).toBe("high")
    expect(thinkingLevelOf({ effort: "medium" })).toBe("medium")
    expect(thinkingLevelOf({ gemma: { thinkingLevel: "on" } })).toBe("on")
  })

  it("is null when the options hold none", () => {
    expect(thinkingLevelOf({})).toBeNull()
    expect(thinkingLevelOf({ google: { temperature: 0.2 } })).toBeNull()
  })
})

describe("thinkingLevelLabelOf", () => {
  it("names the levels of every provider, the on of a model that thinks or does not included", () => {
    expect(thinkingLevelLabelOf("on")?.message).toBe("On")
    expect(thinkingLevelLabelOf("high")?.message).toBe("High")
  })

  it("is null for a level the app does not know", () => {
    expect(thinkingLevelLabelOf("extreme")).toBeNull()
  })
})
