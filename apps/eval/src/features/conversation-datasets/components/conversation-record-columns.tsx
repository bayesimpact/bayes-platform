import type { ConversationDatasetRecordOutputDto } from "@bayes-platform/eval-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans } from "@lingui/react/macro"
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table"
import type { ReactNode } from "react"
import { rowNumberColumnOf } from "@/components/shared/row-number-column"
import { RECORD_ORIGIN_LABELS } from "@/lib/record-status"
import { RecordSelectCheckbox } from "./RecordSelectCheckbox"
import { RecordStatusBadge } from "./RecordStatusBadge"
import { RecordsSelectAllCheckbox } from "./RecordsSelectAllCheckbox"

const columnHelper = createColumnHelper<ConversationDatasetRecordOutputDto>()

/** The texts of the headers, which the table translates. */
const recordColumnLabels = {
  input: msg({ message: "Input", comment: "What an evaluation sends to the agent" }),
  expectedOutput: msg({
    message: "Expected output",
    comment: "The answer an evaluation expects from the agent",
  }),
  status: msg({ message: "Status", comment: "The status of a dataset's records" }),
  origin: msg({ message: "Origin", comment: "Where a record of a dataset comes from" }),
  subset: msg({ message: "Subset", comment: "The subset of a dataset a record belongs to" }),
} satisfies Record<string, MessageDescriptor>

/** A record's text in a cell: whole, on as many lines as it takes. */
function RecordText({ children }: { children: string }) {
  return <p className="min-w-48 whitespace-pre-wrap wrap-anywhere">{children}</p>
}

/**
 * The columns of a dataset's records: the box that picks a record, when asked, then what the agent
 * gets, what it should answer, where its review stands, where it comes from, and the subset it
 * belongs to, when asked.
 */
export function conversationRecordColumnsOf({
  translate,
  isSelectable,
  subsetNameOf,
  renderActions,
}: {
  translate: (descriptor: MessageDescriptor) => string
  /** Whether a box in front of each record picks it, to change it with others. */
  isSelectable: boolean
  /** The name of a record's subset, none for a record of the dataset alone; `null` hides the column. */
  subsetNameOf: ((record: ConversationDatasetRecordOutputDto) => string | null) | null
  /** What the person can do with a record, or `null` when nothing. */
  renderActions: ((record: ConversationDatasetRecordOutputDto) => ReactNode) | null
}): ColumnDef<ConversationDatasetRecordOutputDto, unknown>[] {
  // Safe: each helper call types its own value, and the list holds them as columns of any value.
  const columns = [
    rowNumberColumnOf<ConversationDatasetRecordOutputDto>(),
    columnHelper.accessor("input", {
      header: translate(recordColumnLabels.input),
      enableSorting: false,
      cell: (context) => <RecordText>{context.getValue()}</RecordText>,
    }),
    columnHelper.accessor("expectedOutput", {
      header: translate(recordColumnLabels.expectedOutput),
      enableSorting: false,
      cell: (context) => {
        const comment = context.row.original.comment
        return (
          <div className="flex flex-col gap-1">
            <RecordText>{context.getValue()}</RecordText>
            {comment ? (
              <p className="rounded-md border px-2 py-1.5 text-xs whitespace-pre-wrap wrap-anywhere text-muted-foreground">
                <Trans comment="Before the comment a person wrote in the Studio when they saved an answer as a test case">
                  <span className="font-medium text-foreground">Comment:</span> {comment}
                </Trans>
              </p>
            ) : null}
          </div>
        )
      },
    }),
    columnHelper.accessor("status", {
      header: translate(recordColumnLabels.status),
      enableSorting: false,
      cell: (context) => <RecordStatusBadge status={context.getValue()} />,
    }),
    columnHelper.accessor("origin", {
      header: translate(recordColumnLabels.origin),
      enableSorting: false,
      cell: (context) => {
        const origin = context.getValue()
        return (
          <span className="whitespace-nowrap text-muted-foreground">
            {origin === null ? "–" : translate(RECORD_ORIGIN_LABELS[origin])}
          </span>
        )
      },
    }),
  ] as ColumnDef<ConversationDatasetRecordOutputDto, unknown>[]
  if (isSelectable) {
    columns.unshift(
      columnHelper.display({
        id: "select",
        // The components themselves, so a box stays the same one from one render to the next.
        header: RecordsSelectAllCheckbox,
        cell: RecordSelectCheckbox,
        meta: { headerClassName: "w-8", cellClassName: "w-8" },
      }),
    )
  }
  if (subsetNameOf) {
    columns.push(
      columnHelper.accessor((record) => subsetNameOf(record) ?? "", {
        id: "subset",
        header: translate(recordColumnLabels.subset),
        enableSorting: false,
        cell: (context) => {
          const name = context.getValue()
          return name === "" ? <span className="text-muted-foreground">–</span> : name
        },
      }),
    )
  }
  if (renderActions) {
    columns.push(
      columnHelper.display({
        id: "actions",
        header: () => null,
        cell: (context) => (
          <div className="flex justify-end gap-1">{renderActions(context.row.original)}</div>
        ),
      }),
    )
  }
  return columns
}
