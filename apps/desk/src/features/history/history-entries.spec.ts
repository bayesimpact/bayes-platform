import { describe, expect, it } from "vitest"
import {
  buildConversationSession,
  buildCsvExtractionRun,
  buildExtractionRun,
} from "@/test/factories/agent-sessions.factory"
import {
  conversationEntries,
  extractionEntries,
  groupByPeriod,
  type HistoryEntry,
} from "./history-entries"

const now = new Date(2026, 9, 21, 15, 0).getTime()

const conversationAt = (title: string, date: Date): HistoryEntry => ({
  kind: "conversation",
  id: crypto.randomUUID(),
  title,
  datedAt: date.getTime(),
})

describe("groupByPeriod", () => {
  it("groups by calendar day in the person's time zone, without the empty periods", () => {
    const entries = [
      conversationAt("This morning", new Date(2026, 9, 21, 0, 30)),
      conversationAt("Last night", new Date(2026, 9, 20, 23, 30)),
      conversationAt("Last week", new Date(2026, 9, 14, 12, 0)),
      conversationAt("Last year", new Date(2025, 9, 21, 12, 0)),
    ]

    expect(
      groupByPeriod(entries, now).map((group) => [
        group.period,
        group.entries.map((entry) => (entry.kind === "conversation" ? entry.title : null)),
      ]),
    ).toEqual([
      ["today", ["This morning"]],
      ["yesterday", ["Last night"]],
      ["previous7Days", ["Last week"]],
      ["older", ["Last year"]],
    ])
  })
})

describe("conversationEntries", () => {
  it("dates a conversation by its last change, not by its start", () => {
    const pickedUpToday = buildConversationSession({
      createdAt: new Date(2025, 9, 21, 12, 0).getTime(),
      updatedAt: new Date(2026, 9, 21, 9, 0).getTime(),
    })

    expect(conversationEntries([pickedUpToday])).toEqual([
      expect.objectContaining({ id: pickedUpToday.id, datedAt: pickedUpToday.updatedAt }),
    ])
  })
})

describe("extractionEntries", () => {
  it("mixes documents and CSV files newest first, and reads their state", () => {
    const csvDocumentId = crypto.randomUUID()
    const entries = extractionEntries(
      [
        buildExtractionRun({ documentFileName: "summary.pdf", status: "success", createdAt: 3 }),
        buildExtractionRun({ documentFileName: null, status: "failed", createdAt: 1 }),
      ],
      [
        buildCsvExtractionRun({ csvDocumentId, status: "running", createdAt: 2 }),
        buildCsvExtractionRun({ status: "cancelled", createdAt: 0 }),
      ],
      [{ id: csvDocumentId, fileName: "articles.csv" }],
    )

    expect(
      entries.map((entry) => [entry.kind, entry.kind === "conversation" ? null : entry.state]),
    ).toEqual([
      ["extraction", "done"],
      ["csv", "pending"],
      ["extraction", "failed"],
      ["csv", "done"],
    ])
    expect(entries.map((entry) => (entry.kind === "csv" ? entry.fileName : undefined))).toEqual([
      undefined,
      "articles.csv",
      undefined,
      null,
    ])
  })
})
