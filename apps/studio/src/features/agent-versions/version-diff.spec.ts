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

  it("lists a change of the document tag filter, whatever the order of its tags", () => {
    const pricing = crypto.randomUUID()
    const support = crypto.randomUUID()
    const before = buildAgentVersion({
      revision: 1,
      documentTagFilter: { tagIds: [pricing, support], defaultTagId: null },
    })
    const sameTags = buildAgentVersion({
      revision: 2,
      documentTagFilter: { tagIds: [support, pricing], defaultTagId: null },
    })
    const withDefault = buildAgentVersion({
      revision: 3,
      documentTagFilter: { tagIds: [pricing, support], defaultTagId: support },
    })

    expect(changedAgentVersionFields(before, sameTags, i18n)).toEqual([])
    expect(changedAgentVersionFields(before, withDefault, i18n)).toEqual(["documentTagFilter"])
    expect(changedAgentVersionFields(buildAgentVersion(), before, i18n)).toEqual([
      "documentTagFilter",
    ])
  })

  it("reads a document tag filter as its tags by name and id, then its default", () => {
    const pricing = crypto.randomUUID()
    const support = crypto.randomUUID()
    const tagNames = new Map([
      [pricing, "Pricing"],
      [support, "Support"],
    ])
    const filter = { tagIds: [support, pricing], defaultTagId: null }

    expect(
      agentVersionFieldText(
        buildAgentVersion({ documentTagFilter: filter }),
        "documentTagFilter",
        i18n,
        tagNames,
      ),
    ).toBe(
      [
        "Tags a conversation can pick",
        `  Pricing (${pricing})`,
        `  Support (${support})`,
        "Default",
        "  No default: each conversation picks",
      ].join("\n"),
    )
    // A tag whose name is not known, as while the names load, reads as its id.
    expect(
      agentVersionFieldText(
        buildAgentVersion({ documentTagFilter: { ...filter, defaultTagId: support } }),
        "documentTagFilter",
        i18n,
        new Map([[pricing, "Pricing"]]),
      ),
    ).toContain(`Default\n  ${support}`)
    expect(agentVersionFieldText(buildAgentVersion(), "documentTagFilter", i18n)).toBe("")
  })
})
