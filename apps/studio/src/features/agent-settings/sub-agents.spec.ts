import { describe, expect, it } from "vitest"
import { defaultToolNameOf } from "./sub-agents"

describe("defaultToolNameOf", () => {
  it("keeps the letters of a name, without its accents, in the letters a tool name takes", () => {
    expect(defaultToolNameOf("Rédacteur d'été")).toBe("redacteur_d_ete")
    expect(defaultToolNameOf("  Helpful Assistant!  ")).toBe("helpful_assistant")
  })

  it("names a tool even after a name with no letter it can keep", () => {
    expect(defaultToolNameOf("???")).toBe("agent")
    expect(defaultToolNameOf("a".repeat(80))).toHaveLength(64)
  })
})
