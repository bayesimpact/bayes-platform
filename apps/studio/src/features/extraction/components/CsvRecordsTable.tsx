import { Button } from "@bayes-platform/app-ui/components/button"
import type {
  CsvColumnDto,
  CsvExtractionRecordOutputDto,
  CsvExtractionRecordsOutputDto,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import {
  type ColumnFiltersState,
  getCoreRowModel,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { useId } from "react"
import { DataTable } from "@/components/shared/DataTable"
import { CSV_RECORDS_PAGE_SIZE } from "../api/queries"
import { fieldKeysOf } from "../extraction-fields"
import type { CsvRecordsPage } from "../schemas"
import { recordColumnsOf } from "./csv-record-columns"

export type CsvRecordsTableProps = {
  records: CsvExtractionRecordsOutputDto
  page: CsvRecordsPage
  fileColumns: CsvColumnDto[]
  isRefreshing: boolean
  isLive: boolean
  openRecordId: string | null
  onPageChange: (page: CsvRecordsPage) => void
  onOpenRecord: (record: CsvExtractionRecordOutputDto) => void
}

/**
 * The rows of a CSV run, a page at a time, sorted and filtered by the API: a click on a header
 * sorts by it, the field under it keeps the rows that hold its text, and a click on a row opens
 * it in full. The order and the filters are in the URL.
 */
export function CsvRecordsTable({
  records,
  page,
  fileColumns,
  isRefreshing,
  isLive,
  openRecordId,
  onPageChange,
  onOpenRecord,
}: CsvRecordsTableProps) {
  // The table of TanStack Table v8 changes in place, which the React Compiler cannot memoize.
  "use no memo"
  const { t, i18n } = useLingui()
  const headingId = useId()
  const answerFields = fieldKeysOf(records.records.map((record) => record.agentRawOutput))
  const columns = recordColumnsOf({
    answerFields,
    fileColumns,
    translate: (descriptor) => i18n._(descriptor),
    openLabel: (rowNumber) => t`Open row ${rowNumber}`,
  })
  const sorting: SortingState = page.sortBy
    ? [{ id: page.sortBy, desc: page.sortOrder === "desc" }]
    : []
  const columnFilters: ColumnFiltersState = Object.entries(page.filters ?? {}).map(
    ([id, value]) => ({ id, value }),
  )
  const hasFilters = columnFilters.length > 0
  const table = useReactTable({
    data: records.records,
    columns,
    getRowId: (record) => record.id,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualFiltering: true,
    manualPagination: true,
    state: { sorting, columnFilters },
    onSortingChange: (updater) => {
      const [next] = typeof updater === "function" ? updater(sorting) : updater
      const filters = page.filters
      onPageChange(
        next
          ? { page: 0, filters, sortBy: next.id, sortOrder: next.desc ? "desc" : "asc" }
          : { page: 0, filters },
      )
    },
    // A filter changes the rows: the first page of what it keeps.
    onColumnFiltersChange: (updater) => {
      const next = typeof updater === "function" ? updater(columnFilters) : updater
      const filters = Object.fromEntries(
        next.flatMap(({ id, value }) =>
          typeof value === "string" && value !== "" ? [[id, value]] : [],
        ),
      )
      onPageChange({
        ...page,
        page: 0,
        filters: Object.keys(filters).length > 0 ? filters : undefined,
      })
    },
  })

  const firstRow = records.total === 0 ? 0 : records.page * CSV_RECORDS_PAGE_SIZE + 1
  const lastRow = Math.min(records.total, (records.page + 1) * CSV_RECORDS_PAGE_SIZE)
  const hasNext = lastRow < records.total
  const first = i18n.number(firstRow)
  const last = i18n.number(lastRow)
  const total = i18n.number(records.total)

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 id={headingId} className="px-1 text-sm font-medium">
        <Trans>Results</Trans>
      </h2>
      <DataTable
        table={table}
        isRefreshing={isRefreshing}
        openRowId={openRecordId}
        onRowOpen={(row) => onOpenRecord(row.original)}
        empty={
          hasFilters ? (
            <Trans>No row holds these texts.</Trans>
          ) : isLive ? (
            <Trans>The first rows come in a moment…</Trans>
          ) : (
            <Trans>No rows</Trans>
          )
        }
      />
      {records.total > 0 ? (
        <nav
          aria-label={t`Pages of the results`}
          className="flex items-center justify-between gap-2 px-1 text-sm text-muted-foreground"
        >
          <span className="tabular-nums">
            <Trans>
              Rows {first}–{last} of {total}
            </Trans>
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t`Previous page`}
              disabled={records.page === 0}
              onClick={() => onPageChange({ ...page, page: Math.max(0, records.page - 1) })}
            >
              <ChevronLeftIcon aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t`Next page`}
              disabled={!hasNext}
              onClick={() => onPageChange({ ...page, page: records.page + 1 })}
            >
              <ChevronRightIcon aria-hidden />
            </Button>
          </div>
        </nav>
      ) : null}
    </section>
  )
}
