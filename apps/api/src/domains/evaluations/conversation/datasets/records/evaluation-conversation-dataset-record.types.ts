/**
 * Where the review of a record stands: `draft` until a person reviews its texts, `validated` once
 * one confirmed them, `needs_changes` when something in them has to be corrected.
 */
export type EvaluationConversationDatasetRecordStatus = "draft" | "needs_changes" | "validated"

/**
 * Where a record comes from: an answer saved from a conversation of the Desk, of the playground or
 * of a review campaign, a person who wrote it in Evaluation, or an MCP client.
 */
export type EvaluationConversationDatasetRecordOrigin =
  | "desk"
  | "playground"
  | "review_campaign"
  | "manual"
  | "mcp"
