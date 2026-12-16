import {
  type ConversationDatasetRecordOriginDto,
  type ConversationDatasetRecordOutputDto,
  type ConversationDatasetRecordStatusDto,
  conversationDatasetRecordStatusSchema,
} from "@bayes-platform/eval-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"

/** Where the review of a record stands: a run asks the record whatever its status. */
export type RecordStatus = ConversationDatasetRecordStatusDto

/** The order of the choices of a status: from what nobody reviewed to what is right. */
export const RECORD_STATUS_ORDER = conversationDatasetRecordStatusSchema.options

/** The status of a record, as the app says it. */
export const RECORD_STATUS_LABELS = {
  draft: msg({ message: "Draft", comment: "The status of a record nobody reviewed yet" }),
  needs_changes: msg({
    message: "Needs changes",
    comment: "The status of a record a person reviewed, whose texts have to be corrected",
  }),
  validated: msg({
    message: "Validated",
    comment: "The status of a record a person reviewed and found right",
  }),
} satisfies Record<RecordStatus, MessageDescriptor>

/** Where a record comes from, as the app says it. */
export const RECORD_ORIGIN_LABELS = {
  desk: msg({
    message: "Desk",
    comment: "The origin of a record saved from a conversation of the Desk, the app's name",
  }),
  playground: msg({
    message: "Playground",
    comment: "The origin of a record saved from a conversation of the playground",
  }),
  review_campaign: msg({
    message: "Review campaign",
    comment: "The origin of a record saved from a conversation of a review campaign's tester",
  }),
  manual: msg({
    message: "Added by hand",
    comment: "The origin of a record a person wrote or pasted in Evaluation",
  }),
  mcp: msg({
    message: "MCP",
    comment: "The origin of a record an MCP client added: the protocol's name",
  }),
} satisfies Record<ConversationDatasetRecordOriginDto, MessageDescriptor>

/** How many records have each status. */
export function countRecordsByStatus(
  records: Pick<ConversationDatasetRecordOutputDto, "status">[],
): Record<RecordStatus, number> {
  const counts = { draft: 0, needs_changes: 0, validated: 0 }
  for (const record of records) counts[record.status] += 1
  return counts
}
