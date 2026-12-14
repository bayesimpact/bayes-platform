import { setupI18n } from "@lingui/core"
import { describe, expect, it } from "vitest"
import { buildAgentVersion } from "@/test/factories/agents.factory"
import { agentVersionFieldText, changedAgentVersionFields } from "./version-diff"

const i18n = setupI18n({ locale: "en", messages: { en: {} } })

describe("changedAgentVersionFields", () => {
  it("lists the fields that differ, in the order the diff shows them", () => {
    const before = buildAgentVersion({ revision: 1 })
    const after = buildAgentVersion({
      revision: 2,
      model: "another-model",
      instructions: "Answer in three sentences at most.",
      variables: { tone: "friendly" },
    })

    expect(changedAgentVersionFields(before, after, i18n)).toEqual([
      "instructions",
      "model",
      "variables",
    ])
    expect(changedAgentVersionFields(before, buildAgentVersion({ revision: 3 }), i18n)).toEqual([])
  })

  it("reads a switch as On or Off, an object as indented JSON and nothing as an empty text", () => {
    const version = buildAgentVersion({ variables: { tone: "friendly" } })

    expect(agentVersionFieldText(version, "fillFormEnabled", i18n)).toBe("Off")
    expect(agentVersionFieldText(version, "variables", i18n)).toBe('{\n  "tone": "friendly"\n}')
    expect(agentVersionFieldText(version, "greetingMessage", i18n)).toBe("")
  })
})
