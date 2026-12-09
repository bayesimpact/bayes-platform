import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@bayes-platform/app-ui/components/sheet"
import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import type {
  ExtractionDatasetColumnDto,
  ExtractionRunKeyMappingEntryDto,
  ExtractionRunSeriesParamsDto,
} from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { cn } from "cn"
import { CheckIcon, XIcon } from "lucide-react"
import { RecordSheetBoundary } from "@/components/shared/RecordSheetBoundary"
import { SeriesRunNoRecord } from "@/components/shared/SeriesRunNoRecord"
import { comparedFieldOf, RecordStatusBadge } from "@/features/extraction-runs"
import { cellTextOf } from "@/lib/extraction-columns"
import { SUCCESS_TEXT_CLASSES } from "@/lib/success-classes"
import { extractionRunSeriesRecordQueryOptions } from "../api/queries"

export type ExtractionSeriesRecordSheetProps = {
  seriesParams: ExtractionRunSeriesParamsDto
  /** The key of the record to read, or `null` while the sheet is closed. */
  recordKey: string | null
  /** The columns of the dataset the agent reads. */
  inputColumns: ExtractionDatasetColumnDto[]
  /** The fields the runs of the series read, compared or only shown. */
  keyMapping: ExtractionRunKeyMappingEntryDto[]
  onClose: () => void
}

/**
 * A record of a series, whole: what the agent read and the values expected, then what each run
 * returned, in the order of the runs, each field marked when it matches or not. A run that did
 * not ask the record, or has not answered it yet, says so. A record that cannot load says so in
 * the sheet.
 */
export function ExtractionSeriesRecordSheet({
  seriesParams,
  recordKey,
  inputColumns,
  keyMapping,
  onClose,
}: ExtractionSeriesRecordSheetProps) {
  return (
    <Sheet
      open={recordKey !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
    >
      <SheetContent
        side="right"
        className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
      >
        <SheetHeader className="border-b pr-12">
          <SheetTitle>
            <Trans comment="The title of the sheet that shows what each run of a series gave for one record">
              Record
            </Trans>
          </SheetTitle>
          <SheetDescription>
            <Trans>What the agent read, and each field each run returned.</Trans>
          </SheetDescription>
        </SheetHeader>
        {recordKey === null ? null : (
          <RecordSheetBoundary
            resetKey={recordKey}
            fallback={
              <div className="flex flex-col gap-4 p-4" aria-busy="true">
                <Skeleton className="h-20 w-full rounded-lg" />
                <Skeleton className="h-32 w-full rounded-lg" />
              </div>
            }
          >
            <RecordRuns
              seriesParams={seriesParams}
              recordKey={recordKey}
              inputColumns={inputColumns}
              keyMapping={keyMapping}
            />
          </RecordSheetBoundary>
        )}
      </SheetContent>
    </Sheet>
  )
}

type RecordRunsProps = Pick<
  ExtractionSeriesRecordSheetProps,
  "seriesParams" | "inputColumns" | "keyMapping"
> & { recordKey: string }

/** What each run returned for the record, which the route's loader started to read. */
function RecordRuns({ seriesParams, recordKey, inputColumns, keyMapping }: RecordRunsProps) {
  const { data } = useSuspenseQuery(extractionRunSeriesRecordQueryOptions(seriesParams, recordKey))
  // The row of the dataset is the same in every run that asked it.
  const rowData = data.runs.find((run) => run.record !== null)?.record?.datasetRecordData ?? {}
  const scored = keyMapping.filter((entry) => entry.mode === "scored")
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
      {inputColumns.map((column) => (
        <section key={column.id} className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{column.finalName}</h3>
          <p className="rounded-lg border bg-muted/30 p-3 text-sm whitespace-pre-wrap wrap-anywhere">
            {cellTextOf(rowData[column.id]) || "–"}
          </p>
        </section>
      ))}
      {scored.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">
            <Trans comment="The values the fields of a record should have">Expected values</Trans>
          </h3>
          <dl className="grid gap-2 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-[auto_1fr]">
            {scored.map((entry) => (
              <div key={entry.agentOutputKey} className="contents">
                <dt className="font-mono font-medium">{entry.agentOutputKey}</dt>
                <dd className="whitespace-pre-wrap wrap-anywhere">
                  {cellTextOf(rowData[entry.datasetColumnId]) || "–"}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {data.runs.map(({ runId, position, status, record }) => (
        <section key={runId} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">
              <Trans comment="The title of what one run of a series gave, by its place">
                Run {position}
              </Trans>
            </h3>
            {record ? <RecordStatusBadge status={record.status} /> : null}
          </div>
          {record === null ? (
            <p className="rounded-lg border p-3 text-sm text-muted-foreground">
              <SeriesRunNoRecord status={status} />
            </p>
          ) : record.comparison ? (
            <ul className="flex flex-col divide-y rounded-lg border text-sm">
              {keyMapping.map((entry) => {
                const field = comparedFieldOf(record.comparison, entry.agentOutputKey)
                if (!field) return null
                const isMatch = field.status === "match"
                const Mark = isMatch ? CheckIcon : XIcon
                return (
                  <li key={entry.agentOutputKey} className="flex items-start gap-2 p-3">
                    {field.status === "fyi" ? (
                      <span aria-hidden className="size-4 shrink-0" />
                    ) : (
                      <Mark
                        aria-hidden
                        className={cn(
                          "mt-0.5 size-4 shrink-0",
                          isMatch ? SUCCESS_TEXT_CLASSES : "text-destructive",
                        )}
                      />
                    )}
                    <span className="font-mono font-medium">{entry.agentOutputKey}</span>
                    <span
                      className={cn(
                        "whitespace-pre-wrap wrap-anywhere",
                        field.status === "mismatch" && "text-destructive",
                      )}
                    >
                      {cellTextOf(field.agentValue) || "–"}
                    </span>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="rounded-lg border border-destructive/30 p-3 text-sm whitespace-pre-wrap wrap-anywhere text-destructive">
              {record.errorDetails ?? "–"}
            </p>
          )}
        </section>
      ))}
    </div>
  )
}
