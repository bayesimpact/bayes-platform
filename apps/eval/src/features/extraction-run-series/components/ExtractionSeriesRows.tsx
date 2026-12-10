import type { ExtractionRunSeriesRowDto } from "@bayes-platform/eval-contracts"
import { useLingui } from "@lingui/react/macro"
import {
  type RunSeriesRecordsPageProps,
  RunSeriesRecordsTable,
} from "@/components/shared/RunSeriesRecordsTable"
import { extractionSeriesRowColumnsOf } from "./extraction-series-row-columns"

export type ExtractionSeriesRowsProps = RunSeriesRecordsPageProps<ExtractionRunSeriesRowDto> & {
  /** The columns of the dataset the agent reads, which name a record. */
  inputColumnIds: string[]
}

/**
 * The records of an extraction series, a page of them, the least stable first: what names each,
 * where it stands in each completed run, in how many it matched on every compared field, the
 * fields whose value varies from one run to another, and whether it is stable. A row opens what
 * each run returned, in a sheet.
 */
export function ExtractionSeriesRows({ inputColumnIds, ...props }: ExtractionSeriesRowsProps) {
  const { i18n } = useLingui()
  const columns = extractionSeriesRowColumnsOf({
    rows: props.rows,
    inputColumnIds,
    i18n,
    onOpen: props.onOpen,
  })
  return <RunSeriesRecordsTable {...props} columns={columns} />
}
