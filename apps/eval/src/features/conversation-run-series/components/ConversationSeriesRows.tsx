import type { ConversationRunSeriesRowDto } from "@bayes-platform/eval-contracts"
import { useLingui } from "@lingui/react/macro"
import {
  type RunSeriesRecordsPageProps,
  RunSeriesRecordsTable,
} from "@/components/shared/RunSeriesRecordsTable"
import { conversationSeriesRowColumnsOf } from "./conversation-series-row-columns"

export type ConversationSeriesRowsProps = RunSeriesRecordsPageProps<ConversationRunSeriesRowDto>

/**
 * The records of a conversation series, a page of them, the least stable first: what each asks,
 * the score each completed run gave it, their median and their spread, and whether it is stable.
 * A row opens what each run answered, in a sheet.
 */
export function ConversationSeriesRows(props: ConversationSeriesRowsProps) {
  const { i18n } = useLingui()
  const columns = conversationSeriesRowColumnsOf({ rows: props.rows, i18n, onOpen: props.onOpen })
  return <RunSeriesRecordsTable {...props} columns={columns} />
}
