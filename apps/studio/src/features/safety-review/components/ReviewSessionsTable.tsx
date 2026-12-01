import { fullDateTimeOf } from "@bayes-platform/frontend-lib"
import type { ReviewSessionRowOutputDto } from "@bayes-platform/studio-contracts"
import { useLingui } from "@lingui/react/macro"
import { getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { DataTable } from "@/components/shared/DataTable"
import { CHANNEL_LABELS, SESSION_TYPE_LABELS, shortIdOf } from "../session-labels"
import { reviewSessionColumnsOf } from "./review-session-columns"

export type ReviewSessionsTableProps = {
  /** A page of the sessions a category tagged, as the API gives it. */
  sessions: ReviewSessionRowOutputDto[]
  /** The session open in the panel, which the list marks. */
  selectedSessionId: string | undefined
  onSelectSession: (agentSessionId: string) => void
}

/**
 * A page of the sessions a category tagged: when each started, where it was held, and its id,
 * which opens it in the panel beside the list. The API pages the list, so the table shows the
 * rows as they come.
 */
export function ReviewSessionsTable({
  sessions,
  selectedSessionId,
  onSelectSession,
}: ReviewSessionsTableProps) {
  // The table of TanStack Table v8 changes in place, which the React Compiler cannot memoize.
  "use no memo"
  const { t, i18n } = useLingui()
  const table = useReactTable({
    data: sessions,
    columns: reviewSessionColumnsOf({
      translate: (descriptor) => i18n._(descriptor),
      dateOf: (row) => fullDateTimeOf(row.createdAt, i18n.locale),
      typeOf: (row) => {
        if (row.kind === "public") return i18n._(CHANNEL_LABELS[row.channel ?? "embed"])
        const type = i18n._(SESSION_TYPE_LABELS[row.conversationType ?? "live"])
        return row.isSubSession ? `${type} · ${t`Sub-session`}` : type
      },
      renderSession: (row) => {
        const sessionId = row.sessionId
        return (
          // The id opens the session: a button, which the keyboard reaches.
          <button
            type="button"
            aria-label={t`Open the session ${sessionId}`}
            aria-pressed={selectedSessionId === sessionId}
            className="rounded-sm font-mono text-xs underline-offset-4 hover:underline"
            onClick={() => onSelectSession(sessionId)}
          >
            {shortIdOf(sessionId)}
          </button>
        )
      },
    }),
    getRowId: (row) => row.sessionId,
    manualPagination: true,
    getCoreRowModel: getCoreRowModel(),
  })
  // A page without rows has its own empty state, above: the table never shows empty.
  return <DataTable table={table} empty={null} openRowId={selectedSessionId ?? null} />
}
