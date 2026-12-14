import type { ConversationRunSeriesRowDto } from "@bayes-platform/eval-contracts"
import type { I18n } from "@lingui/core"
import { Trans } from "@lingui/react/macro"
import type { ColumnDef } from "@tanstack/react-table"
import { cn } from "cn"
import { TriangleAlertIcon } from "lucide-react"
import { recordColumnOf, stableColumnOf } from "@/components/shared/run-series-columns"
import { RunRecordScore, scoreOf } from "@/features/conversation-runs"
import { CELL_TEXT_CLASSES } from "@/lib/cell-text"

/**
 * The columns of the records of a conversation series: what each asks, which opens it, the score
 * each completed run gave it, their median and their spread, and whether it is stable.
 */
export function conversationSeriesRowColumnsOf({
  rows,
  i18n,
  onOpen,
}: {
  rows: ConversationRunSeriesRowDto[]
  i18n: I18n
  onOpen: (key: string) => void
}): ColumnDef<ConversationRunSeriesRowDto>[] {
  // Every row holds one score per completed run, in the same order.
  const runs = rows[0]?.scores ?? []
  return [
    recordColumnOf<ConversationRunSeriesRowDto>({
      header: () => <Trans comment="What an evaluation sends to the agent">Input</Trans>,
      labelOf: (row) => row.input,
      className: cn(CELL_TEXT_CLASSES, "max-w-80"),
      onOpen,
      i18n,
    }),
    ...runs.map(
      ({ runId, position }): ColumnDef<ConversationRunSeriesRowDto> => ({
        id: runId,
        header: () => (
          <Trans comment="The header of the column of one run of a series, by its place">
            Run {position}
          </Trans>
        ),
        cell: ({ row }) => {
          const score = row.original.scores.find((entry) => entry.runId === runId)
          return score ? (
            <RunRecordScore record={score} />
          ) : (
            <span className="text-muted-foreground">–</span>
          )
        },
      }),
    ),
    {
      id: "median",
      header: () => (
        <Trans comment="The median of the scores the runs of a series gave a record">Median</Trans>
      ),
      cell: ({ row }) => {
        const median = row.original.median
        return median === null ? "–" : scoreOf(median, i18n.locale)
      },
      meta: { cellClassName: "tabular-nums whitespace-nowrap" },
    },
    {
      id: "spread",
      header: () => (
        <Trans comment="The best score the runs of a series gave a record, minus the worst">
          Spread
        </Trans>
      ),
      cell: ({ row }) => {
        const spread = row.original.spread
        if (spread === null) return "–"
        return (
          <span className={cn("inline-flex items-center gap-1", spread > 0 && "text-destructive")}>
            {spread > 0 ? <TriangleAlertIcon aria-hidden className="size-4" /> : null}
            {i18n.number(spread)}
          </span>
        )
      },
      meta: { cellClassName: "tabular-nums" },
    },
    stableColumnOf<ConversationRunSeriesRowDto>(),
  ]
}
