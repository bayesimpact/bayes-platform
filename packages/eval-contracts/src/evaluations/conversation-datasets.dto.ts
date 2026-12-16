import { z } from "zod"
import { projectParamsSchema } from "../common/params.dto"
import { queryNumberSchema } from "../common/query.dto"

/** The permissions of a project's conversation datasets, which only its evaluators hold. */
export {
  EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_DELETE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
} from "@bayes-platform/permissions"

/** The longest input, and the longest expected output, of a record, in characters. */
export const CONVERSATION_DATASET_RECORD_MAX_LENGTH = 10_000

/** How many records the API returns at most in one page of a dataset: the app reads them all. */
export const CONVERSATION_DATASET_RECORDS_PAGE_SIZE = 100

/** The params of the routes under one conversation dataset. */
export const conversationDatasetParamsSchema = projectParamsSchema.extend({
  datasetId: z.uuid(),
})

export type ConversationDatasetParamsDto = z.output<typeof conversationDatasetParamsSchema>

/** The params of the routes under one record of a dataset. */
export const conversationDatasetRecordParamsSchema = conversationDatasetParamsSchema.extend({
  recordId: z.uuid(),
})

/** The params of the routes under one subset of a dataset. */
export const conversationDatasetSubsetParamsSchema = conversationDatasetParamsSchema.extend({
  subsetId: z.uuid(),
})

/**
 * A subset of a dataset: a name, and some of the dataset's records, which a run can ask alone. A
 * record belongs to one subset at most.
 */
export const conversationDatasetSubsetOutputSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  recordCount: z.number(),
})

export type ConversationDatasetSubsetOutputDto = z.output<
  typeof conversationDatasetSubsetOutputSchema
>

/**
 * What becomes of a subset's records when it is deleted: they go with it, they stay in the dataset
 * out of any subset, or they move to another subset of the dataset.
 */
export const subsetRecordsOnDeleteSchema = z.enum(["delete", "unassign", "move"])

export type SubsetRecordsOnDeleteDto = z.output<typeof subsetRecordsOnDeleteSchema>

/** How a subset is deleted: `moveToSubsetId`, the subset its records move to, with `move` alone. */
export const conversationDatasetSubsetDeleteQuerySchema = z
  .strictObject({
    records: subsetRecordsOnDeleteSchema,
    moveToSubsetId: z.uuid().optional(),
  })
  .refine((query) => (query.records === "move") === (query.moveToSubsetId !== undefined), {
    message: "moveToSubsetId goes with records=move, and only with it",
    path: ["moveToSubsetId"],
  })

export type ConversationDatasetSubsetDeleteQueryDto = z.input<
  typeof conversationDatasetSubsetDeleteQuerySchema
>

/** A dataset of a project: the questions an evaluation asks a conversation agent. */
export const conversationDatasetOutputSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** All its records, those of its subsets included. */
  recordCount: z.number(),
  /** How many of its records a person validated. */
  validatedRecordCount: z.number(),
  /** Its subsets, in the order they were created. */
  subsets: z.array(conversationDatasetSubsetOutputSchema),
  updatedAt: z.number(),
})

export type ConversationDatasetOutputDto = z.output<typeof conversationDatasetOutputSchema>

/**
 * Where the review of a record stands: `draft` until a person reviews its texts, `validated` once
 * one confirmed them, `needs_changes` when something in them has to be corrected. An evaluation
 * asks a record whatever its status.
 */
export const conversationDatasetRecordStatusSchema = z.enum(["draft", "needs_changes", "validated"])

export type ConversationDatasetRecordStatusDto = z.output<
  typeof conversationDatasetRecordStatusSchema
>

/**
 * Where a record comes from: an answer saved from a conversation of the Desk, of the playground or
 * of a review campaign, a person who wrote it here, or an MCP client. The API sets it.
 */
export const conversationDatasetRecordOriginSchema = z.enum([
  "desk",
  "playground",
  "review_campaign",
  "manual",
  "mcp",
])

export type ConversationDatasetRecordOriginDto = z.output<
  typeof conversationDatasetRecordOriginSchema
>

/** A record of a dataset: what to ask the agent, and the answer expected of it. */
export const conversationDatasetRecordOutputSchema = z.object({
  id: z.uuid(),
  input: z.string(),
  expectedOutput: z.string(),
  /** Why the expected output is the reference, for a record saved from an agent's answer. */
  comment: z.string().nullable(),
  /** The subset of the dataset it belongs to: none for a record of the dataset alone. */
  subsetId: z.uuid().nullable(),
  status: conversationDatasetRecordStatusSchema,
  /** None for a record older than the origins. */
  origin: conversationDatasetRecordOriginSchema.nullable(),
  /** Names the two texts of the record: other texts have another one. */
  contentHash: z.string(),
})

export type ConversationDatasetRecordOutputDto = z.output<
  typeof conversationDatasetRecordOutputSchema
>

/** The page of a dataset's records to read: pages count from 0. */
export const conversationDatasetRecordsQuerySchema = z.strictObject({
  page: queryNumberSchema(z.number().int().min(0)),
  limit: queryNumberSchema(z.number().int().min(1).max(100)),
})

/** A page of the records of a dataset, in the order they were added. */
export const conversationDatasetRecordsOutputSchema = z.object({
  records: z.array(conversationDatasetRecordOutputSchema),
  total: z.number(),
  page: z.number(),
  limit: z.number(),
})

export type ConversationDatasetRecordsOutputDto = z.output<
  typeof conversationDatasetRecordsOutputSchema
>

/**
 * The subset of the dataset a record goes to: `null` takes it out of any subset. Optional: a new
 * record without it belongs to the dataset alone, and a changed one stays where it is.
 */
const recordSubsetIdSchema = z.uuid().nullable().optional()

/** The text of a record: what to ask the agent, and the answer expected of it. */
const recordFieldsSchema = z.strictObject({
  input: z.string().trim().min(1).max(CONVERSATION_DATASET_RECORD_MAX_LENGTH),
  expectedOutput: z.string().trim().min(1).max(CONVERSATION_DATASET_RECORD_MAX_LENGTH),
})

/** A record to add to a dataset, or what a record becomes, and the subset it goes to. */
export const conversationDatasetRecordInputSchema = recordFieldsSchema.extend({
  subsetId: recordSubsetIdSchema,
})

export type ConversationDatasetRecordInputDto = z.input<typeof conversationDatasetRecordInputSchema>

/** Several records to add to a dataset at once, all in one subset, or in none. */
export const conversationDatasetRecordsInputSchema = z.strictObject({
  records: z.array(recordFieldsSchema).min(1),
  subsetId: recordSubsetIdSchema,
})

export type ConversationDatasetRecordsInputDto = z.input<
  typeof conversationDatasetRecordsInputSchema
>

/** How many records one move takes at most: more than a dataset's page, fewer than a huge list. */
export const CONVERSATION_DATASET_RECORDS_MOVE_MAX = 1_000

/**
 * Records of a dataset to move to one of its subsets, or to take out of their subset (`null`): they
 * stay in the dataset either way.
 */
export const conversationDatasetRecordsMoveInputSchema = z.strictObject({
  recordIds: z.array(z.uuid()).min(1).max(CONVERSATION_DATASET_RECORDS_MOVE_MAX),
  subsetId: z.uuid().nullable(),
})

export type ConversationDatasetRecordsMoveInputDto = z.input<
  typeof conversationDatasetRecordsMoveInputSchema
>

/** How many records one change of status takes at most. */
export const CONVERSATION_DATASET_RECORDS_STATUS_MAX = 1_000

/**
 * Records of a dataset, each with the texts the person read, and the status they all get: the API
 * answers 409 when one has other texts, so nobody validates a text they did not see.
 */
export const conversationDatasetRecordsStatusInputSchema = z.strictObject({
  records: z
    .array(z.strictObject({ id: z.uuid(), contentHash: z.string().min(1).max(100) }))
    .min(1)
    .max(CONVERSATION_DATASET_RECORDS_STATUS_MAX),
  status: conversationDatasetRecordStatusSchema,
})

export type ConversationDatasetRecordsStatusInputDto = z.input<
  typeof conversationDatasetRecordsStatusInputSchema
>
