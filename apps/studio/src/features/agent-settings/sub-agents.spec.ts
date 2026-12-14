import { subAgentInputSchema } from "@bayes-platform/studio-contracts"
import { describe, expect, it } from "vitest"
import { defaultToolNameOf } from "./sub-agents"

describe("defaultToolNameOf", () => {
  it("puts the name in lower case after ask_, with an underscore between the words", () => {
    expect(defaultToolNameOf("Helpful Assistant")).toBe("ask_helpful_assistant")
  })

  it("replaces an accented letter with its base letter", () => {
    expect(defaultToolNameOf("Rédacteur d'été")).toBe("ask_redacteur_d_ete")
    expect(defaultToolNameOf("Grand âge")).toBe("ask_grand_age")
  })

  it("replaces an accented letter written as a letter and a combining accent", () => {
    expect(defaultToolNameOf("Protégé")).toBe("ask_protege")
  })

  it("spells out the letters that have no base letter", () => {
    expect(defaultToolNameOf("Œuvre et Straße")).toBe("ask_oeuvre_et_strasse")
    expect(defaultToolNameOf("Æther Sønder")).toBe("ask_aether_sonder")
  })

  it("removes the punctuation at the start and at the end", () => {
    expect(defaultToolNameOf("  (Pricing & Support!)  ")).toBe("ask_pricing_support")
  })

  it("keeps neither a hyphen nor an underscore of the name as it is", () => {
    expect(defaultToolNameOf("Pre-sales_Team")).toBe("ask_pre_sales_team")
  })

  it("falls back to a generic name when no letter or digit is left", () => {
    expect(defaultToolNameOf("日本語")).toBe("ask_sub_agent")
    expect(defaultToolNameOf("???")).toBe("ask_sub_agent")
  })

  it("cuts a name longer than the API takes, and never ends on an underscore", () => {
    expect(defaultToolNameOf("a".repeat(80))).toBe(`ask_${"a".repeat(60)}`)
    expect(defaultToolNameOf(`${"a".repeat(59)} long name`)).toBe(`ask_${"a".repeat(59)}`)
  })

  it("gives a name the API accepts, whatever the agent's name", () => {
    const names = ["Helpful Assistant", "Œuvre et Straße", "日本語", "a".repeat(80), "  -  "]
    for (const name of names) {
      const subAgent = {
        childAgentId: crypto.randomUUID(),
        toolName: defaultToolNameOf(name),
        description: "",
        enabled: true,
        mode: "relay",
      }
      expect(subAgentInputSchema.safeParse(subAgent).success).toBe(true)
    }
  })
})
