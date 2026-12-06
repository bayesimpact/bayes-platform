import { AgentModel, DocumentsRagMode } from "@bayes-platform/api-contracts"
import { describe, expect, it } from "@jest/globals"
import type {
  AgentSettingsCreateFields,
  AgentSettingsUpdateFields,
} from "@/domains/agents/settings/agent.settings.types"
import {
  extractAgentSettingsCreateFields,
  extractAgentSettingsUpdateFields,
  hasSameAgentSettings,
  normalizeGreetingMessagesByLocale,
  pickGreetingMessage,
  requiresUpdateAgentSettings,
} from "./agent.settings.functions"

const fullFields: AgentSettingsCreateFields = {
  instructions: "You are a helpful assistant",
  documentsRagMode: DocumentsRagMode.All,
  providerOptions: {},
  model: AgentModel._Mock,
  deletedTemperature: 0.7,
  outputJsonSchema: { type: "object" },
  greetingMessage: "Hello there",
  variables: { topic: "the product tour" },
}

describe("extractAgentSettingsCreateFields", () => {
  it("extracts all known settings fields", () => {
    expect(extractAgentSettingsCreateFields(fullFields)).toEqual(fullFields)
  })

  it("only picks the whitelisted keys and drops unknown ones", () => {
    const result = extractAgentSettingsCreateFields({
      ...fullFields,
      id: "some-id",
      revision: 3,
      organizationId: "org-id",
    })

    expect(result).toEqual(fullFields)
    expect(result).not.toHaveProperty("id")
    expect(result).not.toHaveProperty("revision")
    expect(result).not.toHaveProperty("organizationId")
  })

  it("returns only the keys present in the input", () => {
    const result = extractAgentSettingsCreateFields({
      instructions: "Just instructions",
      model: AgentModel._Mock,
    })

    expect(result).toEqual({
      instructions: "Just instructions",
      model: AgentModel._Mock,
    })
  })

  it("preserves nullish values when the key is present", () => {
    const result = extractAgentSettingsCreateFields({
      greetingMessage: null,
      outputJsonSchema: null,
    })

    expect(result).toEqual({ greetingMessage: null, outputJsonSchema: null })
    expect(result).toHaveProperty("greetingMessage")
    expect(result).toHaveProperty("outputJsonSchema")
  })

  it("returns an empty object when no known keys are present", () => {
    expect(extractAgentSettingsCreateFields({ unrelated: "value" })).toEqual({})
  })
})

describe("extractAgentSettingsUpdateFields", () => {
  it("extracts all known settings fields", () => {
    expect(extractAgentSettingsUpdateFields(fullFields)).toEqual(fullFields)
  })

  it("only picks the whitelisted keys and drops unknown ones", () => {
    const result = extractAgentSettingsUpdateFields({
      instructions: "Updated",
      deletedTemperature: 0.2,
      somethingElse: true,
    })

    expect(result).toEqual({ instructions: "Updated", deletedTemperature: 0.2 })
    expect(result).not.toHaveProperty("somethingElse")
  })

  it("returns an empty object when no known keys are present", () => {
    expect(extractAgentSettingsUpdateFields({})).toEqual({})
  })
})

describe("requiresNewAgentSettingsRevision", () => {
  it("returns false when settings are identical", () => {
    expect(
      requiresUpdateAgentSettings({
        initialAgentSettings: fullFields,
        modifiedAgentSettings: { ...fullFields },
      }),
    ).toBe(false)
  })

  it("returns false for two empty settings objects", () => {
    expect(
      requiresUpdateAgentSettings({
        initialAgentSettings: {},
        modifiedAgentSettings: {},
      }),
    ).toBe(false)
  })

  it("treats a resended variables map with the same content as no change", () => {
    expect(
      requiresUpdateAgentSettings({
        initialAgentSettings: { variables: { topic: "the product tour" } },
        modifiedAgentSettings: { variables: { topic: "the product tour" } },
      }),
    ).toBe(false)
  })

  it("returns true when the variables map content changes", () => {
    expect(
      requiresUpdateAgentSettings({
        initialAgentSettings: { variables: { topic: "the product tour" } },
        modifiedAgentSettings: { variables: { topic: "the refund policy" } },
      }),
    ).toBe(true)
  })

  it("returns true when a field value changes", () => {
    expect(
      requiresUpdateAgentSettings({
        initialAgentSettings: fullFields,
        modifiedAgentSettings: { ...fullFields, instructions: "Changed" },
      }),
    ).toBe(true)
  })

  it("returns true when a field is added", () => {
    const initial: Partial<AgentSettingsUpdateFields> = { instructions: "Same" }
    const modified: Partial<AgentSettingsUpdateFields> = {
      instructions: "Same",
      greetingMessage: "New greeting",
    }

    expect(
      requiresUpdateAgentSettings({
        initialAgentSettings: initial,
        modifiedAgentSettings: modified,
      }),
    ).toBe(true)
  })

  it("returns true when a field is removed", () => {
    expect(
      requiresUpdateAgentSettings({
        initialAgentSettings: { instructions: "Same", greetingMessage: "Greeting" },
        modifiedAgentSettings: { instructions: "Same" },
      }),
    ).toBe(true)
  })

  it("treats undefined on both sides as no change", () => {
    expect(
      requiresUpdateAgentSettings({
        initialAgentSettings: { instructions: "Same", greetingMessage: undefined },
        modifiedAgentSettings: { instructions: "Same" },
      }),
    ).toBe(false)
  })

  it("treats null vs undefined as a change", () => {
    expect(
      requiresUpdateAgentSettings({
        initialAgentSettings: { greetingMessage: null },
        modifiedAgentSettings: { greetingMessage: undefined },
      }),
    ).toBe(true)
  })

  it("ignores changes to keys outside the settings whitelist", () => {
    expect(
      requiresUpdateAgentSettings({
        initialAgentSettings: {
          instructions: "Same",
          id: "a",
        } as Partial<AgentSettingsUpdateFields>,
        modifiedAgentSettings: {
          instructions: "Same",
          id: "b",
        } as Partial<AgentSettingsUpdateFields>,
      }),
    ).toBe(false)
  })
})

describe("hasSameAgentSettings", () => {
  it("is true for two revisions with the same values, objects included", () => {
    const copy = structuredClone(fullFields)

    expect(hasSameAgentSettings(fullFields, copy)).toBe(true)
  })

  it("is false when a text field differs", () => {
    expect(hasSameAgentSettings(fullFields, { ...fullFields, instructions: "Be brief" })).toBe(
      false,
    )
  })

  it("does not count the order of an object's keys", () => {
    const schema = { type: "object", properties: { title: { type: "string" } } }
    const reordered = { properties: { title: { type: "string" } }, type: "object" }

    expect(
      hasSameAgentSettings(
        { ...fullFields, outputJsonSchema: schema },
        { ...fullFields, outputJsonSchema: reordered },
      ),
    ).toBe(true)
  })

  it("is false when the form schema differs", () => {
    expect(
      hasSameAgentSettings(fullFields, { ...fullFields, outputJsonSchema: { type: "array" } }),
    ).toBe(false)
  })

  it("treats a missing value and null as the same", () => {
    expect(
      hasSameAgentSettings(
        { ...fullFields, greetingMessage: null },
        { ...fullFields, greetingMessage: undefined },
      ),
    ).toBe(true)
  })
})

describe("normalizeGreetingMessagesByLocale", () => {
  it("lowercases the locales, trims the texts and drops the empty ones", () => {
    expect(
      normalizeGreetingMessagesByLocale({ EN: " Hello ", fr: "  ", "fr-CG": "Mbote" }),
    ).toEqual({ en: "Hello", "fr-cg": "Mbote" })
  })

  it("gives null when no greeting is left, and keeps undefined for an update without it", () => {
    expect(normalizeGreetingMessagesByLocale({ en: "", fr: " " })).toBeNull()
    expect(normalizeGreetingMessagesByLocale(null)).toBeNull()
    expect(normalizeGreetingMessagesByLocale(undefined)).toBeUndefined()
  })
})

describe("pickGreetingMessage", () => {
  const settings = {
    greetingMessage: "Bonjour",
    greetingMessagesByLocale: { en: "Hello", "fr-cg": "Mbote" },
  }

  it("greets in the page's locale when the agent has it", () => {
    expect(pickGreetingMessage(settings, "en")).toBe("Hello")
    expect(pickGreetingMessage(settings, "fr-CG")).toBe("Mbote")
    expect(pickGreetingMessage(settings, "fr_CG")).toBe("Mbote")
  })

  it("falls back from a regional locale to its language", () => {
    expect(pickGreetingMessage(settings, "en-GB")).toBe("Hello")
  })

  it("falls back to the agent's greeting without a locale or a match", () => {
    expect(pickGreetingMessage(settings)).toBe("Bonjour")
    expect(pickGreetingMessage(settings, "de")).toBe("Bonjour")
    expect(pickGreetingMessage({ ...settings, greetingMessagesByLocale: null }, "en")).toBe(
      "Bonjour",
    )
  })

  it("gives null when the agent has no greeting at all", () => {
    expect(
      pickGreetingMessage({ greetingMessage: null, greetingMessagesByLocale: null }, "en"),
    ).toBe(null)
    expect(
      pickGreetingMessage({ greetingMessage: "  ", greetingMessagesByLocale: null }),
    ).toBeNull()
  })
})
