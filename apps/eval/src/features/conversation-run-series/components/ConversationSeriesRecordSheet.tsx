import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@bayes-platform/app-ui/components/sheet"
import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import { Markdown } from "@bayes-platform/chat"
import type { ConversationRunSeriesParamsDto } from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { RecordSheetBoundary } from "@/components/shared/RecordSheetBoundary"
import { SeriesRunNoRecord } from "@/components/shared/SeriesRunNoRecord"
import { RunRecordScore, RunRecordStatusBadge } from "@/features/conversation-runs"
import { conversationRunSeriesRecordQueryOptions } from "../api/queries"

export type ConversationSeriesRecordSheetProps = {
  seriesParams: ConversationRunSeriesParamsDto
  /** The key of the record to read, or `null` while the sheet is closed. */
  recordKey: string | null
  onClose: () => void
}

/**
 * A record of a series, whole: what it asks and what it expects, then what each run answered, in
 * the order of the runs, with the score the judge gave. A run that did not ask it, or has not
 * answered it yet, says so. A record that cannot load says so in the sheet.
 */
export function ConversationSeriesRecordSheet({
  seriesParams,
  recordKey,
  onClose,
}: ConversationSeriesRecordSheetProps) {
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
            <Trans>What the agent got, what it should answer, and what each run answered.</Trans>
          </SheetDescription>
        </SheetHeader>
        {recordKey === null ? null : (
          <RecordSheetBoundary resetKey={recordKey} fallback={<RecordSkeleton />}>
            <RecordRuns seriesParams={seriesParams} recordKey={recordKey} />
          </RecordSheetBoundary>
        )}
      </SheetContent>
    </Sheet>
  )
}

/** A block of the sheet: its name, then its text. */
function Block({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="rounded-lg border bg-muted/30 p-3 text-sm">{children}</div>
    </section>
  )
}

function RecordSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-4" aria-busy="true">
      <Skeleton className="h-20 w-full rounded-lg" />
      <Skeleton className="h-32 w-full rounded-lg" />
      <Skeleton className="h-32 w-full rounded-lg" />
    </div>
  )
}

type RecordRunsProps = {
  seriesParams: ConversationRunSeriesParamsDto
  recordKey: string
}

/** What each run gave for the record, which the route's loader started to read. */
function RecordRuns({ seriesParams, recordKey }: RecordRunsProps) {
  const { data } = useSuspenseQuery(
    conversationRunSeriesRecordQueryOptions(seriesParams, recordKey),
  )
  // What the record asks is the same in every run that asked it.
  const asked = data.runs.find((run) => run.record !== null)?.record ?? null
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
      {asked ? (
        <>
          <Block title={<Trans comment="What an evaluation sends to the agent">Input</Trans>}>
            <p className="whitespace-pre-wrap wrap-anywhere">{asked.input}</p>
          </Block>
          <Block
            title={
              <Trans comment="The answer an evaluation expects from the agent">
                Expected output
              </Trans>
            }
          >
            <Markdown>{asked.expectedOutput}</Markdown>
          </Block>
        </>
      ) : null}
      {data.runs.map(({ runId, position, status, record }) => (
        <section key={runId} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">
              <Trans comment="The title of what one run of a series gave, by its place">
                Run {position}
              </Trans>
            </h3>
            {record ? (
              <>
                <RunRecordScore record={record} />
                <RunRecordStatusBadge status={record.status} />
              </>
            ) : null}
          </div>
          <div className="rounded-lg border bg-muted/30 p-3 text-sm">
            {record === null ? (
              <p className="text-muted-foreground">
                <SeriesRunNoRecord status={status} />
              </p>
            ) : record.output ? (
              <Markdown>{record.output}</Markdown>
            ) : record.status === "error" ? (
              <p className="whitespace-pre-wrap wrap-anywhere text-destructive">
                {record.errorDetails ?? "–"}
              </p>
            ) : (
              <p className="text-muted-foreground">
                <Trans comment="A record of a run with no answer from the agent">No answer.</Trans>
              </p>
            )}
          </div>
        </section>
      ))}
    </div>
  )
}
