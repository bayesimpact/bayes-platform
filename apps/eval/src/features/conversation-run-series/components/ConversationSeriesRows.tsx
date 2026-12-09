import { Badge } from "@bayes-platform/app-ui/components/badge"
import {
  type ConversationRunSeriesRowDto,
  RUN_SERIES_ROWS_PAGE_SIZE,
} from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { type ColumnDef, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { cn } from "cn"
import { TriangleAlertIcon } from "lucide-react"
import { DataTable } from "@/components/shared/DataTable"
import { rowNumberColumnOf } from "@/components/shared/row-number-column"
import { TableLoadError } from "@/components/shared/TableLoadError"
import { TableLoadingRows } from "@/components/shared/TableLoadingRows"
import { TablePagination } from "@/components/shared/TablePagination"
import { RunRecordScore, scoreOf } from "@/features/conversation-runs"
import { CELL_TEXT_CLASSES } from "@/lib/cell-text"
import { SUCCESS_BADGE_CLASSES } from "@/lib/success-classes"

export type ConversationSeriesRowsProps = {
  /** A page of the records of the series, the least stable first. */
  rows: ConversationRunSeriesRowDto[]
  /** The page shown, counted from 0, and how many records the series holds. */
  page: number
  total: number
  onPageChange: (page: number) => void
  /** Whether the page of the records is still on its way, with none to show yet. */
  isLoading: boolean
  /** While another page loads, the rows of the previous one show. */
  isRefreshing: boolean
  /** Whether the page of the records could not load, and what reads it again. */
  hasFailed: boolean
  onRetry: () => void
  /** The key of the record whose sheet is open. */
  openKey: string | null
  onOpen: (key: string) => void
}

/**
 * The records of a conversation series, a page of them, the least stable first: what each asks,
 * the score each completed run gave it, their median and their spread, and whether it is stable.
 * A row opens what each run answered, in a sheet.
 */
export function ConversationSeriesRows({
  rows,
  page,
  total,
  onPageChange,
  isLoading,
  isRefreshing,
  hasFailed,
  onRetry,
  openKey,
  onOpen,
}: ConversationSeriesRowsProps) {
  // The table of TanStack Table v8 changes in place, which the React Compiler cannot memoize.
  "use no memo"
  const { t, i18n } = useLingui()
  // Every row holds one score per completed run, in the same order.
  const runs = rows[0]?.scores ?? []
  const columns: ColumnDef<ConversationRunSeriesRowDto>[] = [
    rowNumberColumnOf<ConversationRunSeriesRowDto>(page * RUN_SERIES_ROWS_PAGE_SIZE + 1),
    {
      id: "input",
      header: () => <Trans comment="What an evaluation sends to the agent">Input</Trans>,
      cell: ({ row }) => {
        const input = row.original.input
        return (
          <button
            type="button"
            aria-label={t`Open the record: ${input}`}
            title={input}
            // The row opens the record on a click: the button's own click would open it twice.
            onClick={(event) => {
              event.stopPropagation()
              onOpen(row.original.key)
            }}
            className={cn(
              CELL_TEXT_CLASSES,
              "max-w-80 cursor-pointer rounded-sm text-left font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            )}
          >
            {input}
          </button>
        )
      },
    },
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
    {
      id: "stable",
      header: () => (
        <Trans comment="Whether a record got the same score in every run of a series">
          Stability
        </Trans>
      ),
      cell: ({ row }) =>
        row.original.isStable ? (
          <Badge variant="secondary" className={SUCCESS_BADGE_CLASSES}>
            <Trans comment="A record that got the same result in every run of a series">
              Stable
            </Trans>
          </Badge>
        ) : null,
    },
  ]
  const table = useReactTable({
    data: rows,
    columns,
    getRowId: (row) => row.key,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    enableSorting: false,
  })
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">
        <Trans comment="The title of the records of a series">Records</Trans>
      </h2>
      <DataTable
        table={table}
        onRowOpen={(row) => onOpen(row.original.key)}
        openRowId={openKey}
        isRefreshing={isRefreshing}
        empty={
          isLoading ? (
            <TableLoadingRows>
              <Trans>Loading the records…</Trans>
            </TableLoadingRows>
          ) : hasFailed ? (
            <TableLoadError onRetry={onRetry}>
              <Trans>The records could not load.</Trans>
            </TableLoadError>
          ) : (
            <Trans>This series has no record yet.</Trans>
          )
        }
      />
      <TablePagination
        page={page}
        pageSize={RUN_SERIES_ROWS_PAGE_SIZE}
        total={total}
        onPageChange={onPageChange}
      />
    </section>
  )
}
