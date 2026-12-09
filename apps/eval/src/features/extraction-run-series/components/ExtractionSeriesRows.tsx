import { Badge } from "@bayes-platform/app-ui/components/badge"
import {
  type ExtractionRunSeriesRowDto,
  RUN_SERIES_ROWS_PAGE_SIZE,
} from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { type ColumnDef, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { DataTable } from "@/components/shared/DataTable"
import { rowNumberColumnOf } from "@/components/shared/row-number-column"
import { TableLoadError } from "@/components/shared/TableLoadError"
import { TableLoadingRows } from "@/components/shared/TableLoadingRows"
import { TablePagination } from "@/components/shared/TablePagination"
import { RecordStatusBadge } from "@/features/extraction-runs"
import { recordLabelOf } from "@/lib/extraction-columns"
import { SUCCESS_BADGE_CLASSES } from "@/lib/success-classes"

export type ExtractionSeriesRowsProps = {
  /** A page of the records of the series, the least stable first. */
  rows: ExtractionRunSeriesRowDto[]
  /** The columns of the dataset the agent reads, which name a record. */
  inputColumnIds: string[]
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
 * The records of an extraction series, a page of them, the least stable first: what names each,
 * where it stands in each completed run, in how many it matched on every compared field, the
 * fields whose value varies from one run to another, and whether it is stable. A row opens what
 * each run returned, in a sheet.
 */
export function ExtractionSeriesRows({
  rows,
  inputColumnIds,
  page,
  total,
  onPageChange,
  isLoading,
  isRefreshing,
  hasFailed,
  onRetry,
  openKey,
  onOpen,
}: ExtractionSeriesRowsProps) {
  // The table of TanStack Table v8 changes in place, which the React Compiler cannot memoize.
  "use no memo"
  const { t } = useLingui()
  // Every row holds one result per completed run, in the same order.
  const runs = rows[0]?.results ?? []
  const columns: ColumnDef<ExtractionRunSeriesRowDto>[] = [
    rowNumberColumnOf<ExtractionRunSeriesRowDto>(page * RUN_SERIES_ROWS_PAGE_SIZE + 1),
    {
      id: "record",
      header: () => (
        <Trans comment="The header of the column of the records of a series">Record</Trans>
      ),
      cell: ({ row }) => {
        const label = recordLabelOf(row.original.datasetRecordData, inputColumnIds) || "–"
        return (
          <button
            type="button"
            aria-label={t`Open the record: ${label}`}
            title={label}
            // The row opens the record on a click: the button's own click would open it twice.
            onClick={(event) => {
              event.stopPropagation()
              onOpen(row.original.key)
            }}
            className="line-clamp-2 max-w-96 min-w-40 cursor-pointer rounded-sm text-left font-medium whitespace-normal wrap-anywhere outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {label}
          </button>
        )
      },
    },
    ...runs.map(
      ({ runId, position }): ColumnDef<ExtractionRunSeriesRowDto> => ({
        id: runId,
        header: () => (
          <Trans comment="The header of the column of one run of a series, by its place">
            Run {position}
          </Trans>
        ),
        cell: ({ row }) => {
          const status = row.original.results.find((result) => result.runId === runId)?.status
          return status ? (
            <RecordStatusBadge status={status} />
          ) : (
            <span className="text-muted-foreground">–</span>
          )
        },
      }),
    ),
    {
      id: "perfectMatches",
      header: () => (
        <Trans comment="In how many runs of a series a record matched on every compared field">
          Perfect matches
        </Trans>
      ),
      cell: ({ row }) => `${row.original.perfectMatches}/${row.original.results.length}`,
      meta: { cellClassName: "tabular-nums" },
    },
    {
      id: "varyingFields",
      header: () => (
        <Trans comment="The fields whose value differs from one run of a series to another">
          Varying fields
        </Trans>
      ),
      cell: ({ row }) => {
        const fields = row.original.varyingFields
        if (fields.length === 0) return <span className="text-muted-foreground">–</span>
        return <span className="font-mono text-destructive">{fields.join(", ")}</span>
      },
    },
    {
      id: "stable",
      header: () => (
        <Trans comment="Whether a record got the same result in every run of a series">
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
