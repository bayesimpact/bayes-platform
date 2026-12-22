import { setupI18n } from "@lingui/core"
import { describe, expect, it } from "vitest"
import { buildAgentVersion, buildProjectAgent } from "@/test/factories/agents.factory"
import { buildMyOrganization, buildMyProject } from "@/test/factories/projects.factory"
import { agentVersionFieldText, changedAgentVersionFields } from "./agent-version-diff"

const agent = buildProjectAgent(buildMyProject(buildMyOrganization()))
const i18n = setupI18n({ locale: "en", messages: { en: {} } })

describe("changedAgentVersionFields", () => {
  it("lists the fields that differ, in the order the diff shows them", () => {
    const before = buildAgentVersion(agent, 1)
    const after = buildAgentVersion(agent, 2, {
      model: "another-model",
      instructions: "Answer in three sentences at most.",
      variables: { tone: "friendly" },
    })

    expect(changedAgentVersionFields(before, after, i18n)).toEqual([
      "instructions",
      "model",
      "variables",
    ])
    expect(changedAgentVersionFields(before, buildAgentVersion(agent, 3), i18n)).toEqual([])
  })

  it("reads a switch as On or Off, an object as indented JSON and nothing as an empty text", () => {
    const version = buildAgentVersion(agent, 1, {
      variables: { tone: "friendly" },
      greetingMessage: undefined,
    })

    expect(agentVersionFieldText(version, "variables", i18n)).toBe('{\n  "tone": "friendly"\n}')
    expect(agentVersionFieldText(version, "greetingMessage", i18n)).toBe("")
    expect(agentVersionFieldText(version, "fillFormEnabled", i18n)).toBe("Off")
  })

  it("lists a change of the document tag filter, whatever the order of its tags", () => {
    const pricing = { id: crypto.randomUUID(), name: "Pricing" }
    const support = { id: crypto.randomUUID(), name: "Support" }
    const before = buildAgentVersion(agent, 1, {
      documentTagFilter: { options: [pricing, support], defaultTagId: null },
    })
    const sameTags = buildAgentVersion(agent, 2, {
      documentTagFilter: { options: [support, pricing], defaultTagId: null },
    })
    const withDefault = buildAgentVersion(agent, 3, {
      documentTagFilter: { options: [pricing, support], defaultTagId: support.id },
    })

    expect(changedAgentVersionFields(before, sameTags, i18n)).toEqual([])
    expect(changedAgentVersionFields(before, withDefault, i18n)).toEqual(["documentTagFilter"])
    expect(changedAgentVersionFields(buildAgentVersion(agent, 4), before, i18n)).toEqual([
      "documentTagFilter",
    ])
  })

  it("reads a document tag filter as its tags by name and id, then its default", () => {
    const pricing = { id: crypto.randomUUID(), name: "Pricing" }
    const support = { id: crypto.randomUUID(), name: "Support" }
    const filter = { options: [support, pricing], defaultTagId: null }

    expect(
      agentVersionFieldText(
        buildAgentVersion(agent, 1, { documentTagFilter: filter }),
        "documentTagFilter",
        i18n,
      ),
    ).toBe(
      [
        "Tags a conversation can pick",
        `  Pricing (${pricing.id})`,
        `  Support (${support.id})`,
        "Default",
        "  No default: each conversation picks",
      ].join("\n"),
    )
    expect(
      agentVersionFieldText(
        buildAgentVersion(agent, 1, {
          documentTagFilter: { ...filter, defaultTagId: support.id },
        }),
        "documentTagFilter",
        i18n,
      ),
    ).toContain(`Default\n  Support (${support.id})`)
    expect(agentVersionFieldText(buildAgentVersion(agent, 1), "documentTagFilter", i18n)).toBe("")
  })
})
