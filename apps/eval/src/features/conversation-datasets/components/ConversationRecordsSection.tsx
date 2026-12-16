import { Button } from "@bayes-platform/app-ui/components/button"
import { ButtonGroup } from "@bayes-platform/app-ui/components/button-group"
import type {
  ConversationDatasetParamsDto,
  ConversationDatasetSubsetOutputDto,
} from "@bayes-platform/eval-contracts"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { PlusIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { DataTable } from "@/components/shared/DataTable"
import { NO_SUBSET, subsetOf } from "@/lib/dataset-subsets"
import type { RecordStatus } from "@/lib/record-status"
import { conversationDatasetRecordsQueryOptions } from "../api/queries"
import { useChangeRecordsStatus } from "../hooks/use-change-records-status"
import { useRecordFocus } from "../hooks/use-record-focus"
import { ConversationRecordDialogs, type RecordAction } from "./ConversationRecordDialogs"
import { conversationRecordColumnsOf } from "./conversation-record-columns"
import { RecordActionsMenu } from "./RecordActionsMenu"
import { RecordsSelectionBar } from "./RecordsSelectionBar"
import { RecordsStatusFilter } from "./RecordsStatusFilter"
import { RecordsStatusSummary } from "./RecordsStatusSummary"
import { SubsetsBar } from "./SubsetsBar"

export type ConversationRecordsSectionProps = {
  dataset: ConversationDatasetParamsDto
  /** The subsets of the dataset, oldest first. */
  subsets: ConversationDatasetSubsetOutputDto[]
  /**
   * The id of the subset whose records show, or `NO_SUBSET` for the records of none, which the URL
   * holds: none shows them all.
   */
  subsetId: string | null
  onSubsetChange: (subsetId: string | null) => void
  /** The status whose records show, which the URL holds: none shows them all. */
  status: RecordStatus | null
  onStatusChange: (status: RecordStatus | null) => void
  /** Whether the person adds, changes and deletes records, and creates and renames subsets. */
  canEdit: boolean
  /** Whether the person deletes subsets, with their records and their runs. */
  canDeleteSubsets: boolean
}

/**
 * The records of a dataset, however many, all of them or those of one of its subsets or of one
 * status, with how many are validated, the ways to add, change and delete them, and to manage the
 * subsets.
 */
export function ConversationRecordsSection({
  dataset,
  subsets,
  subsetId,
  onSubsetChange,
  status,
  onStatusChange,
  canEdit,
  canDeleteSubsets,
}: ConversationRecordsSectionProps) {
  // The table of TanStack Table v8 changes in place, which the React Compiler cannot memoize.
  "use no memo"
  const { i18n } = useLingui()
  const { data: allRecords } = useSuspenseQuery(conversationDatasetRecordsQueryOptions(dataset))
  const { changeStatus, isPending: isStatusPending } = useChangeRecordsStatus(dataset)
  const [action, setAction] = useState<RecordAction | null>(null)
  // A subset deleted since the URL named it shows every record.
  const subset = subsetOf(subsets, subsetId)
  const shownSubsetId = subset?.id ?? null
  // The records of no subset, while the dataset has subsets.
  const isNoSubsetShown = subsetId === NO_SUBSET && subsets.length > 0
  // The same arrays from one render to the next, which the table needs.
  const subsetRecords = useMemo(
    () =>
      isNoSubsetShown
        ? allRecords.filter((record) => record.subsetId === null)
        : shownSubsetId === null
          ? allRecords
          : allRecords.filter((record) => record.subsetId === shownSubsetId),
    [allRecords, shownSubsetId, isNoSubsetShown],
  )
  const records = useMemo(
    () =>
      status === null ? subsetRecords : subsetRecords.filter((record) => record.status === status),
    [subsetRecords, status],
  )
  const recordFocus = useRecordFocus(records)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  // Only the records shown stay picked: one that moved away or was deleted lets go by itself.
  const selectedRecords = records.filter((record) => selectedIds.includes(record.id))
  const rowSelection = Object.fromEntries(selectedRecords.map((record) => [record.id, true]))
  const isSelectable = canEdit && allRecords.length > 0
  const showSubset = (nextSubsetId: string | null) => {
    setSelectedIds([])
    onSubsetChange(nextSubsetId)
  }
  const showStatus = (nextStatus: RecordStatus | null) => {
    setSelectedIds([])
    onStatusChange(nextStatus)
  }
  const table = useReactTable({
    data: records,
    columns: conversationRecordColumnsOf({
      translate: (descriptor) => i18n._(descriptor),
      isSelectable,
      // The subset of each record, while every record shows.
      subsetNameOf:
        subsets.length > 0 && subset === null && !isNoSubsetShown
          ? (record) => subsetOf(subsets, record.subsetId)?.name ?? null
          : null,
      renderActions: canEdit
        ? (record) => (
            <RecordActionsMenu
              recordId={record.id}
              status={record.status}
              isStatusPending={isStatusPending}
              onSetStatus={(next) => {
                recordFocus.onStatusChange(record)
                changeStatus([record], next)
              }}
              onEdit={() => {
                recordFocus.onDialogOpen(record)
                setAction({ kind: "edit", record })
              }}
              onDelete={() => {
                recordFocus.onDialogOpen(record)
                setAction({ kind: "delete", record })
              }}
            />
          )
        : null,
    }),
    state: { rowSelection },
    enableRowSelection: isSelectable,
    onRowSelectionChange: (updater) => {
      const selection = typeof updater === "function" ? updater(rowSelection) : updater
      setSelectedIds(Object.keys(selection).filter((recordId) => selection[recordId] === true))
    },
    getRowId: (record) => record.id,
    getCoreRowModel: getCoreRowModel(),
  })
  // Those of every status, which the choice of one does not change.
  const total = subsetRecords.length
  return (
    <section ref={recordFocus.sectionRef} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">
            <Trans comment="The title of the records of a dataset">Records</Trans>
          </h2>
          <p className="text-sm text-muted-foreground">
            <Plural value={total} _0="No record yet" one="# record" other="# records" />
          </p>
        </div>
        {canEdit ? (
          <ButtonGroup>
            <Button variant="outline" onClick={() => setAction({ kind: "add" })}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              <Trans>Add a record</Trans>
            </Button>
            <Button variant="outline" onClick={() => setAction({ kind: "bulk" })}>
              <Trans comment="Opens the dialog that adds several records to a dataset at once">
                Bulk add
              </Trans>
            </Button>
          </ButtonGroup>
        ) : null}
      </div>
      {total > 0 ? <RecordsStatusSummary records={subsetRecords} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {canEdit || subsets.length > 0 ? (
            <SubsetsBar
              dataset={dataset}
              recordCount={allRecords.length}
              noSubsetRecordCount={allRecords.filter((record) => record.subsetId === null).length}
              subsets={subsets}
              subset={subset}
              isNoSubsetShown={isNoSubsetShown}
              onSubsetChange={showSubset}
              canEdit={canEdit}
              canDelete={canDeleteSubsets}
            />
          ) : null}
          {allRecords.length > 0 ? (
            <RecordsStatusFilter records={subsetRecords} status={status} onChange={showStatus} />
          ) : null}
        </div>
        {isSelectable ? (
          <RecordsSelectionBar
            dataset={dataset}
            subsets={subsets}
            shownSubset={subset}
            selectedRecords={selectedRecords}
            isStatusPending={isStatusPending}
            onSetStatus={(next) => {
              const changedIds = new Set(selectedRecords.map((record) => record.id))
              // A record picked while the API answered stays picked.
              changeStatus(selectedRecords, next, () =>
                setSelectedIds((ids) => ids.filter((id) => !changedIds.has(id))),
              )
            }}
            onClear={() => setSelectedIds([])}
            focusAfterStatus={recordFocus.filterButton}
          />
        ) : null}
      </div>
      <DataTable
        table={table}
        empty={
          total > 0 ? (
            <Trans>No record has this status.</Trans>
          ) : isNoSubsetShown ? (
            <Trans>Every record of this dataset is in a subset.</Trans>
          ) : subset === null ? (
            <Trans>This dataset has no record yet.</Trans>
          ) : (
            <Trans>This subset has no record yet.</Trans>
          )
        }
      />
      <ConversationRecordDialogs
        dataset={dataset}
        subsets={subsets}
        subsetId={shownSubsetId}
        action={action}
        focusTarget={recordFocus.focusTarget}
        onAdded={() => {
          // The records added are drafts, which the choice of another status would hide.
          if (status !== null && status !== "draft") showStatus(null)
        }}
        onClose={() => setAction(null)}
      />
    </section>
  )
}
