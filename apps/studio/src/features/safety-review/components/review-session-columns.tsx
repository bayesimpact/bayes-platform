import { Badge } from "@bayes-platform/app-ui/components/badge"
import type { ReviewSessionRowOutputDto } from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table"
import type { ReactNode } from "react"

const columnHelper = createColumnHelper<ReviewSessionRowOutputDto>()

/** The texts of the headers, which the table translates. */
const reviewSessionColumnLabels = {
  date: msg({ message: "Date", comment: "The column of the day a session started" }),
  type: msg({ message: "Type", comment: "The column of where a session was held" }),
  session: msg({ message: "Session", comment: "The column of a session's id" }),
} satisfies Record<string, MessageDescriptor>

/** The columns of the sessions a category tagged: when, where, and the id that opens one. */
export function reviewSessionColumnsOf({
  translate,
  dateOf,
  typeOf,
  renderSession,
}: {
  translate: (descriptor: MessageDescriptor) => string
  /** When a session started, as the list tells it. */
  dateOf: (row: ReviewSessionRowOutputDto) => string
  /** Where a session was held: its kind of conversation, or its public channel. */
  typeOf: (row: ReviewSessionRowOutputDto) => string
  /** The id of a session, as the button that opens it. */
  renderSession: (row: ReviewSessionRowOutputDto) => ReactNode
}): ColumnDef<ReviewSessionRowOutputDto, unknown>[] {
  return [
    columnHelper.display({
      id: "date",
      header: translate(reviewSessionColumnLabels.date),
      cell: (context) => dateOf(context.row.original),
    }),
    columnHelper.display({
      id: "type",
      header: translate(reviewSessionColumnLabels.type),
      cell: (context) => <Badge variant="outline">{typeOf(context.row.original)}</Badge>,
    }),
    columnHelper.display({
      id: "session",
      header: translate(reviewSessionColumnLabels.session),
      cell: (context) => renderSession(context.row.original),
    }),
  ]
}
