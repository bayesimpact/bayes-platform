import type {
  AgentParamsDto,
  AgentTypeDto,
  ConversationSessionOutputDto,
  ExtractionRunOutputDto,
} from "@bayes-platform/studio-contracts"
import type { I18n, MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"

/** The agent whose history the sidebar shows: its type says which list makes it. */
export type HistoryAgent = AgentParamsDto & { type: AgentTypeDto }

/** How an entry's run went, when it can still be pending or has failed. */
export type HistoryEntryState = "done" | "pending" | "failed"

/** One line of the history: a playground conversation, or the extraction of a document. */
export type HistoryEntry =
  | { kind: "conversation"; id: string; title: string | null; createdAt: number }
  | {
      kind: "extraction"
      id: string
      fileName: string | null
      state: HistoryEntryState
      createdAt: number
    }

/** What an entry is named when it has no name of its own, for each kind. */
const UNTITLED_ENTRY_TITLES = {
  conversation: msg`New conversation`,
  extraction: msg`Untitled document`,
} as const satisfies Record<HistoryEntry["kind"], MessageDescriptor>

/** An entry's title, as the history, its menu and its page show it. */
export function entryTitleOf(entry: HistoryEntry, i18n: I18n): string {
  const name = entry.kind === "conversation" ? entry.title : entry.fileName
  return name ?? i18n._(UNTITLED_ENTRY_TITLES[entry.kind])
}

export function conversationEntries(conversations: ConversationSessionOutputDto[]): HistoryEntry[] {
  return conversations.map((conversation) => ({
    kind: "conversation",
    id: conversation.id,
    title: conversation.title ?? null,
    createdAt: conversation.createdAt,
  }))
}

export function extractionEntries(extractionRuns: ExtractionRunOutputDto[]): HistoryEntry[] {
  return extractionRuns.map((run) => ({
    kind: "extraction",
    id: run.id,
    fileName: run.documentFileName,
    state: run.status === "success" ? "done" : run.status,
    createdAt: run.createdAt,
  }))
}

/** The periods the sidebar groups the history by, newest first. */
export type HistoryPeriod = "today" | "yesterday" | "previous7Days" | "previous30Days" | "older"

export type HistoryGroup = { period: HistoryPeriod; entries: HistoryEntry[] }

const PERIODS: HistoryPeriod[] = ["today", "yesterday", "previous7Days", "previous30Days", "older"]

/** The number of calendar days between two moments, in the person's time zone. */
function calendarDaysBetween(earlier: number, later: number): number {
  const startOfDay = (moment: number) => {
    const date = new Date(moment)
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  }
  return Math.round((startOfDay(later) - startOfDay(earlier)) / (24 * 60 * 60 * 1000))
}

function periodOf(createdAt: number, now: number): HistoryPeriod {
  const days = calendarDaysBetween(createdAt, now)
  if (days <= 0) return "today"
  if (days === 1) return "yesterday"
  if (days <= 7) return "previous7Days"
  if (days <= 30) return "previous30Days"
  return "older"
}

/** The entries grouped by period, keeping their order, without the empty periods. */
export function groupByPeriod(entries: HistoryEntry[], now: number): HistoryGroup[] {
  return PERIODS.flatMap((period) => {
    const periodEntries = entries.filter((entry) => periodOf(entry.createdAt, now) === period)
    return periodEntries.length > 0 ? [{ period, entries: periodEntries }] : []
  })
}

/** Whether one of these extractions still goes on. */
export function hasPendingExtractionRun(runs: ExtractionRunOutputDto[] | undefined): boolean {
  return (runs ?? []).some((run) => run.status === "pending")
}
