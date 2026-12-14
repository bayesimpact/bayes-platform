import { RUN_SERIES_ROWS_PAGE_SIZE } from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { type ColumnDef, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { DataTable } from "./DataTable"
import { rowNumberColumnOf } from "./row-number-column"
import { TableLoadError } from "./TableLoadError"
import { TableLoadingRows } from "./TableLoadingRows"
import { TablePagination } from "./TablePagination"

/** What the page of a series gives the table of its records, whatever the type of its agent. */
export type RunSeriesRecordsPageProps<TRow> = {
  /** A page of the records of the series, the least stable first. */
  rows: TRow[]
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

export type RunSeriesRecordsTableProps<TRow extends { key: string }> =
  RunSeriesRecordsPageProps<TRow> & {
    /** The columns after the number of each row, the record's first: what each run gave it. */
    columns: ColumnDef<TRow>[]
  }

/**
 * The records of a series, for an agent of any type, a page of them: the number of each row, then
 * the columns its type gives, while the page loads, when it fails or when there is none. A row
 * opens its record.
 */
export function RunSeriesRecordsTable<TRow extends { key: string }>({
  rows,
  columns,
  page,
  total,
  onPageChange,
  isLoading,
  isRefreshing,
  hasFailed,
  onRetry,
  openKey,
  onOpen,
}: RunSeriesRecordsTableProps<TRow>) {
  // The table of TanStack Table v8 changes in place, which the React Compiler cannot memoize.
  "use no memo"
  const table = useReactTable({
    data: rows,
    columns: [rowNumberColumnOf<TRow>(page * RUN_SERIES_ROWS_PAGE_SIZE + 1), ...columns],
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
