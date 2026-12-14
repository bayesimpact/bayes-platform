import type { UseQueryResult } from "@tanstack/react-query"
import type { RunSeriesRecordsPageProps } from "@/components/shared/RunSeriesRecordsTable"
import type { RunSeriesSearch } from "@/lib/run-series-search"

/** No row yet: the same list from one render to the next, which the table needs. */
const NO_ROWS: never[] = []

/**
 * The records of a series' page, for an agent of any type: the page of them the URL names, and the
 * record whose sheet is open. Until the page loads, the table counts the records of the first.
 */
export function useRunSeriesRecords<TRow>({
  rowsPage,
  firstPageTotal,
  search,
  onSearchChange,
}: {
  /** The page of the stability the URL names, as `useQuery` reads it: its rows, of how many. */
  rowsPage: UseQueryResult<{ rows: TRow[]; total: number }>
  /** How many records the first page counted, which the loader read. */
  firstPageTotal: number
  search: RunSeriesSearch
  onSearchChange: (search: RunSeriesSearch) => void
}): {
  table: RunSeriesRecordsPageProps<TRow>
  sheet: { recordKey: string | null; onClose: () => void }
} {
  const rows: TRow[] = rowsPage.data?.rows ?? NO_ROWS
  return {
    table: {
      rows,
      page: search.page ?? 0,
      total: rowsPage.data?.total ?? firstPageTotal,
      isLoading: rowsPage.isPending,
      isRefreshing: rowsPage.isPlaceholderData,
      hasFailed: rowsPage.isError,
      onRetry: () => void rowsPage.refetch(),
      onPageChange: (next) => onSearchChange({ ...search, page: next }),
      openKey: search.record ?? null,
      onOpen: (key) => onSearchChange({ ...search, record: key }),
    },
    sheet: {
      recordKey: search.record ?? null,
      onClose: () => onSearchChange({ ...search, record: undefined }),
    },
  }
}
