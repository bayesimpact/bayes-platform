import { describe, expect, it } from "vitest"
import type { ChatMessage } from "./chat-messages"
import { navigatorEntriesOf, searchNavigatorEntries } from "./message-navigator"
import { taskCheckLine } from "./task-checks"

function message(overrides: Partial<ChatMessage>): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: "user",
    content: "",
    status: "completed",
    toolNames: [],
    toolResults: [],
    createdAt: null,
    failure: null,
    sources: [],
    resources: [],
    attachment: null,
    mcpApps: [],
    followUpQuestions: [],
    ...overrides,
  }
}

describe("navigatorEntriesOf", () => {
  it("lists the person's messages in their order, and leaves the replies out", () => {
    const first = message({ content: "What does the Pro plan cover?" })
    const reply = message({ role: "assistant", content: "It covers unlimited teams." })
    const second = message({ content: "And the price?" })

    expect(navigatorEntriesOf([first, reply, second])).toEqual([
      { id: first.id, label: "What does the Pro plan cover?" },
      { id: second.id, label: "And the price?" },
    ])
  })

  it("names a message by its text on one line, its quotes and its code as plain text", () => {
    const [entry] = navigatorEntriesOf([
      message({
        content: "Explain\n  <quote>unlimited teams</quote>\nand `seats`",
      }),
    ])

    expect(entry?.label).toBe("Explain unlimited teams and seats")
  })

  it("hides the lines that tick tasks, as the conversation does", () => {
    const tick = taskCheckLine({
      replyId: crypto.randomUUID(),
      item: 0,
      isChecked: true,
      text: "Call the supplier",
    })
    const [entry] = navigatorEntriesOf([message({ content: `Done with this one\n${tick}` })])

    expect(entry?.label).toBe("Done with this one")
  })

  it("names a message with no text by its file, else by the tasks it ticked", () => {
    const tick = taskCheckLine({
      replyId: crypto.randomUUID(),
      item: 1,
      isChecked: false,
      text: "Call the supplier",
    })
    const entries = navigatorEntriesOf([
      message({ attachment: { documentId: null, fileName: "pricing.pdf" } }),
      message({ content: tick }),
    ])

    expect(entries.map((entry) => entry.label)).toEqual(["pricing.pdf", "Call the supplier"])
  })

  it("leaves out a message with nothing to name it", () => {
    expect(navigatorEntriesOf([message({ content: "   " })])).toEqual([])
  })
})

describe("searchNavigatorEntries", () => {
  const entries = [
    { id: "pricing", label: "What does the Pro plan cover?" },
    { id: "support", label: "How do I reach support?" },
  ]

  it("keeps every entry for a blank search", () => {
    expect(searchNavigatorEntries(entries, "  ")).toEqual(entries)
  })

  it("keeps the entries whose text holds the search, whatever its case", () => {
    expect(searchNavigatorEntries(entries, " PRO plan ")).toEqual([entries[0]])
  })

  it("never matches the id of a message", () => {
    expect(searchNavigatorEntries(entries, "pricing")).toEqual([])
  })
})
