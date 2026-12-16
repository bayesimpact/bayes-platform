import { z } from "zod"

/**
 * The permissions that save a reply as a test case: changing the project's conversation
 * datasets, and creating one for a project that has none to pick.
 */
export {
  EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
} from "@bayes-platform/permissions"

/** The shortest name a conversation dataset can have. */
export const TEST_CASE_DATASET_NAME_MIN_LENGTH = 3

/** A conversation dataset of a project: the app reads only these fields. */
export const testCaseDatasetOutputSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  recordCount: z.number(),
})

export type TestCaseDatasetOutputDto = z.output<typeof testCaseDatasetOutputSchema>

/**
 * How the input of a test case is built: a question that stands on its own, which an LLM writes
 * from the whole conversation, or the person's last message as it was sent. A run replays one
 * turn, so the last message alone can lose what the earlier turns settled.
 */
export const testCaseInputModeSchema = z.enum(["conversation", "lastMessage"])

export type TestCaseInputModeDto = z.output<typeof testCaseInputModeSchema>

/** Asks an LLM for the input of a test case, in a mode, or in the one that suits the conversation. */
export const draftTestCaseInputInputSchema = z.strictObject({
  agentMessageId: z.uuid(),
  inputMode: testCaseInputModeSchema.nullable(),
})

/** The input an LLM drafted, with what lets the person switch mode. */
export const testCaseInputDraftOutputSchema = z.object({
  inputMode: testCaseInputModeSchema,
  input: z.string(),
  lastUserMessage: z.string(),
  /** The turns of the conversation before the last message. */
  earlierTurnCount: z.number(),
})

export type TestCaseInputDraftOutputDto = z.output<typeof testCaseInputDraftOutputSchema>

/** Asks an LLM for the answer the agent should have given, from what is wrong with its own. */
export const draftTestCaseExpectedOutputInputSchema = z.strictObject({
  agentMessageId: z.uuid(),
  comment: z.string(),
})

export const testCaseExpectedOutputDraftOutputSchema = z.object({ expectedOutput: z.string() })

/** Asks an LLM to take the personal data out of a text. */
export const anonymizeTestCaseTextInputSchema = z.strictObject({
  agentMessageId: z.uuid(),
  text: z.string(),
})

export const anonymizedTestCaseTextOutputSchema = z.object({ text: z.string() })

/** A test case to save: a record of an existing dataset, or of a new one created with it. */
export const createTestCaseInputSchema = z.strictObject({
  datasetId: z.uuid().nullable(),
  newDatasetName: z.string().nullable(),
  input: z.string(),
  expectedOutput: z.string(),
  /** What makes the answer good or bad, kept with the record. */
  comment: z.string().nullable(),
  /** The reply being saved: its conversation gives the record its origin. */
  agentMessageId: z.uuid(),
})

export type CreateTestCaseInputDto = z.input<typeof createTestCaseInputSchema>

/** Where a saved test case landed. */
export const createdTestCaseOutputSchema = z.object({
  datasetId: z.uuid(),
  recordId: z.uuid(),
})
