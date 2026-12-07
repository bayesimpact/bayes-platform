import { Button } from "@bayes-platform/app-ui/components/button"
import { ButtonGroup } from "@bayes-platform/app-ui/components/button-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import type {
  ConversationDatasetParamsDto,
  ConversationDatasetSubsetOutputDto,
} from "@bayes-platform/eval-contracts"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { EllipsisIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useMemo, useState } from "react"
import { DataTable } from "@/components/shared/DataTable"
import { subsetOf } from "@/lib/dataset-subsets"
import { conversationDatasetRecordsQueryOptions } from "../api/queries"
import { ConversationRecordDialogs, type RecordAction } from "./ConversationRecordDialogs"
import { conversationRecordColumnsOf } from "./conversation-record-columns"
import { SubsetsBar } from "./SubsetsBar"

export type ConversationRecordsSectionProps = {
  dataset: ConversationDatasetParamsDto
  /** The subsets of the dataset, oldest first. */
  subsets: ConversationDatasetSubsetOutputDto[]
  /** The id of the subset whose records show, which the URL holds: none shows them all. */
  subsetId: string | null
  onSubsetChange: (subsetId: string | null) => void
  /** Whether the person adds, changes and deletes records, and creates and renames subsets. */
  canEdit: boolean
  /** Whether the person deletes subsets, with their records and their runs. */
  canDeleteSubsets: boolean
}

/**
 * The records of a dataset, however many, all of them or those of one of its subsets, with the
 * ways to add, change and delete them, and to manage the subsets.
 */
export function ConversationRecordsSection({
  dataset,
  subsets,
  subsetId,
  onSubsetChange,
  canEdit,
  canDeleteSubsets,
}: ConversationRecordsSectionProps) {
  // The table of TanStack Table v8 changes in place, which the React Compiler cannot memoize.
  "use no memo"
  const { t, i18n } = useLingui()
  const { data: allRecords } = useSuspenseQuery(conversationDatasetRecordsQueryOptions(dataset))
  const [action, setAction] = useState<RecordAction | null>(null)
  // A subset deleted since the URL named it shows every record.
  const subset = subsetOf(subsets, subsetId)
  const shownSubsetId = subset?.id ?? null
  // The same array from one render to the next, which the table needs.
  const records = useMemo(
    () =>
      shownSubsetId === null
        ? allRecords
        : allRecords.filter((record) => record.subsetId === shownSubsetId),
    [allRecords, shownSubsetId],
  )
  const table = useReactTable({
    data: records,
    columns: conversationRecordColumnsOf({
      translate: (descriptor) => i18n._(descriptor),
      // The subset of each record, while every record shows.
      subsetNameOf:
        subsets.length > 0 && subset === null
          ? (record) => subsetOf(subsets, record.subsetId)?.name ?? null
          : null,
      renderActions: canEdit
        ? (record) => (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t`More actions on the record`}
                  />
                }
              >
                <EllipsisIcon aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setAction({ kind: "edit", record })}>
                  <PencilIcon aria-hidden />
                  <Trans comment="Changes a record of a dataset">Edit</Trans>
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setAction({ kind: "delete", record })}
                >
                  <Trash2Icon aria-hidden />
                  <Trans comment="Deletes a record of a dataset">Delete</Trans>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )
        : null,
    }),
    getRowId: (record) => record.id,
    getCoreRowModel: getCoreRowModel(),
  })
  const total = records.length
  return (
    <section className="flex flex-col gap-3">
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
      {canEdit || subsets.length > 0 ? (
        <SubsetsBar
          dataset={dataset}
          recordCount={allRecords.length}
          subsets={subsets}
          subset={subset}
          onSubsetChange={onSubsetChange}
          canEdit={canEdit}
          canDelete={canDeleteSubsets}
        />
      ) : null}
      <DataTable
        table={table}
        empty={
          subset === null ? (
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
        onClose={() => setAction(null)}
      />
    </section>
  )
}
