import { describe, expect, it } from "vitest"
import { buildAgentVersion } from "@/test/factories/agents.factory"
import { draftChangesOf, formValuesOf } from "./schemas"

const saved = formValuesOf(
  buildAgentVersion({
    instructions: "You help {{customer_name}}, on the {{plan}} plan.",
    greetingMessage: "Hello!",
    variables: { plan: "Pro" },
  }),
)

describe("draftChangesOf", () => {
  it("sends nothing while no field differs from what was saved", () => {
    expect(draftChangesOf(saved, saved)).toEqual({})
  })

  it("sends the settings that changed, and no other", () => {
    expect(
      draftChangesOf(
        { ...saved, instructions: "You help {{customer_name}}.", memoryMode: "ask" },
        saved,
      ),
    ).toEqual({ instructions: "You help {{customer_name}}.", memoryMode: "ask", variables: null })
  })

  it("leaves hidden defaults untouched when instructions change without prompt variables", () => {
    expect(
      draftChangesOf({ ...saved, instructions: "Hello" }, saved, { hasPromptVariables: false }),
    ).toEqual({ instructions: "Hello" })
  })

  it("sends the document tag filter once it changes, and null once it is off", () => {
    const tagId = crypto.randomUUID()
    const withScope = {
      ...saved,
      documentsRagMode: "tags" as const,
      documentTagIds: [tagId, crypto.randomUUID()],
      documentTagFilterEnabled: true,
      documentTagFilterTagIds: [tagId],
      documentTagFilterDefault: tagId,
    }
    const withTags = { ...withScope, documentTagFilterEnabled: false }
    expect(draftChangesOf(withScope, withTags)).toEqual({
      documentTagFilter: { tagIds: [tagId], defaultTagId: tagId },
    })
    expect(draftChangesOf(withTags, withScope)).toEqual({ documentTagFilter: null })
  })

  it("keeps the document tag filter to the tags mode and to the agent's tags", () => {
    const kept = crypto.randomUUID()
    const removed = crypto.randomUUID()
    const before = {
      ...saved,
      documentsRagMode: "tags" as const,
      documentTagIds: [kept, removed],
      documentTagFilterEnabled: true,
      documentTagFilterTagIds: [kept, removed],
      // The default is the tag the agent stops searching: it leaves with it.
      documentTagFilterDefault: removed,
    }
    expect(draftChangesOf({ ...before, documentTagIds: [kept] }, before)).toEqual({
      documentsRagMode: "tags",
      documentTagIds: [kept],
      tagsToAdd: [],
      tagsToRemove: [removed],
      documentTagFilter: null,
    })
    expect(draftChangesOf({ ...before, documentsRagMode: "all" }, before)).toMatchObject({
      documentsRagMode: "all",
      documentTagFilter: null,
    })
  })

  it("takes away a document tag filter stored for an agent with a single tag", () => {
    const tagId = crypto.randomUUID()
    // Stored before the filter asked for two tags: the form no longer shows it.
    const stored = {
      ...saved,
      documentsRagMode: "tags" as const,
      documentTagIds: [tagId],
      documentTagFilterEnabled: true,
      documentTagFilterTagIds: [tagId],
      documentTagFilterDefault: "",
    }
    expect(draftChangesOf({ ...stored, memoryMode: "ask" }, stored)).toEqual({
      memoryMode: "ask",
      documentTagFilter: null,
    })
    const cleared = { ...stored, documentTagFilterEnabled: false }
    expect(draftChangesOf({ ...cleared, memoryMode: "ask" }, cleared)).toEqual({
      memoryMode: "ask",
    })
  })

  it("takes a blank greeting and blank guidance away", () => {
    const before = { ...saved, followUpSuggestionsInstructions: "Stay short." }
    expect(
      draftChangesOf(
        { ...before, greetingMessage: " ", followUpSuggestionsInstructions: "" },
        before,
      ),
    ).toEqual({ greetingMessage: null, followUpSuggestionsInstructions: null })
  })

  it("sends the defaults of the declared variables only, the blank ones left out", () => {
    expect(
      draftChangesOf(
        { ...saved, variables: { plan: "Team", customer_name: " ", gone: "old" } },
        saved,
      ),
    ).toEqual({ variables: { plan: "Team" } })
  })

  it("sends the greetings by language, the blank ones left out, and null once none is left", () => {
    const before = { ...saved, greetingMessagesByLocale: { en: "Hello!" } }
    expect(
      draftChangesOf({ ...before, greetingMessagesByLocale: { en: "Hi!", es: " " } }, before),
    ).toEqual({ greetingMessagesByLocale: { en: "Hi!" } })
    expect(draftChangesOf({ ...before, greetingMessagesByLocale: {} }, before)).toEqual({
      greetingMessagesByLocale: null,
    })
  })

  it("opens the form on the greetings by language a version holds", () => {
    const version = buildAgentVersion({ greetingMessagesByLocale: { es: "¡Hola!" } })
    expect(formValuesOf(version).greetingMessagesByLocale).toEqual({ es: "¡Hola!" })
    expect(saved.greetingMessagesByLocale).toEqual({})
  })
})
