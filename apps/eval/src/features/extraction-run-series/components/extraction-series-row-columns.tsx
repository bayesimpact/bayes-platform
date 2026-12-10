import type { ExtractionRunSeriesRowDto } from "@bayes-platform/eval-contracts"
import type { I18n } from "@lingui/core"
import { Trans } from "@lingui/react/macro"
import type { ColumnDef } from "@tanstack/react-table"
import { recordColumnOf, stableColumnOf } from "@/components/shared/run-series-columns"
import { RecordStatusBadge } from "@/features/extraction-runs"
import { recordLabelOf } from "@/lib/extraction-columns"

/**
 * The columns of the records of an extraction series: what names each, which opens it, where it
 * stands in each completed run, in how many it matched on every compared field, the fields whose
 * value varies from one run to another, and whether it is stable.
 */
export function extractionSeriesRowColumnsOf({
  rows,
  inputColumnIds,
  i18n,
  onOpen,
}: {
  rows: ExtractionRunSeriesRowDto[]
  /** The columns of the dataset the agent reads, which name a record. */
  inputColumnIds: string[]
  i18n: I18n
  onOpen: (key: string) => void
}): ColumnDef<ExtractionRunSeriesRowDto>[] {
  // Every row holds one result per completed run, in the same order.
  const runs = rows[0]?.results ?? []
  return [
    recordColumnOf<ExtractionRunSeriesRowDto>({
      header: () => (
        <Trans comment="The header of the column of the records of a series">Record</Trans>
      ),
      labelOf: (row) => recordLabelOf(row.datasetRecordData, inputColumnIds) || "–",
      className: "line-clamp-2 max-w-96 min-w-40 whitespace-normal wrap-anywhere",
      onOpen,
      i18n,
    }),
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
      cell: ({ row }) => {
        const matched = i18n.number(row.original.perfectMatches)
        const runCount = i18n.number(row.original.results.length)
        return (
          <Trans comment="In how many completed runs of a series a record matched on every compared field, out of all">
            {matched} / {runCount}
          </Trans>
        )
      },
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
    stableColumnOf<ExtractionRunSeriesRowDto>(),
  ]
}
