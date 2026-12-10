import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@bayes-platform/app-ui/components/sheet"
import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import { Trans } from "@lingui/react/macro"
import type { ReactNode } from "react"
import { RecordSheetBoundary } from "./RecordSheetBoundary"

export type RunSeriesRecordSheetProps = {
  /** The key of the record to read, or `null` while the sheet is closed. */
  recordKey: string | null
  /** What the sheet shows of a record, as the type of agent words it. */
  description: ReactNode
  /** What each run gave for the record, which reads it on its own. */
  renderRecord: (recordKey: string) => ReactNode
  onClose: () => void
}

/**
 * The sheet of a record of a series, for an agent of any type: it waits for the record with its
 * own skeleton, and a record that cannot load says so in the sheet, with a retry.
 */
export function RunSeriesRecordSheet({
  recordKey,
  description,
  renderRecord,
  onClose,
}: RunSeriesRecordSheetProps) {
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
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        {recordKey === null ? null : (
          <RecordSheetBoundary
            resetKey={recordKey}
            fallback={
              <div className="flex flex-col gap-4 p-4" aria-busy="true">
                <Skeleton className="h-20 w-full rounded-lg" />
                <Skeleton className="h-32 w-full rounded-lg" />
                <Skeleton className="h-32 w-full rounded-lg" />
              </div>
            }
          >
            {renderRecord(recordKey)}
          </RecordSheetBoundary>
        )}
      </SheetContent>
    </Sheet>
  )
}
