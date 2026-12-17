import { z } from "zod"
import { DATASET_NAME_MIN_LENGTH } from "../evaluations/datasets.dto"

/**
 * How the input of a test case is built: a question that stands on its own, which an LLM writes
 * from the whole conversation, or the person's last message as it was sent. A run replays one
 * turn, so the last message alone can lose what the earlier turns settled.
 */
export const testCaseInputModeSchema = z.enum(["conversation", "lastMessage"])

export type TestCaseInputModeDto = z.output<typeof testCaseInputModeSchema>

/** Asks for the input of a test case, in a mode, or in the one that suits the conversation. */
export const draftTestCaseInputInputSchema = z.strictObject({
  agentMessageId: z.uuid(),
  inputMode: testCaseInputModeSchema.nullable(),
})

/** The drafted input, with what lets the person switch mode. */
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
  comment: z.string().trim().min(1),
})

export const testCaseExpectedOutputDraftOutputSchema = z.object({ expectedOutput: z.string() })

/** Asks an LLM to take the personal data out of a text. */
export const anonymizeTestCaseTextInputSchema = z.strictObject({
  agentMessageId: z.uuid(),
  text: z.string().trim().min(1),
})

export const anonymizedTestCaseTextOutputSchema = z.object({ text: z.string() })

/**
 * A reply of a tester's session to save as a test case: a record of an existing dataset, or of a
 * new one created with it when `datasetId` is null. It names no message: the session of the route
 * gives the record its origin.
 */
export const createReviewerTestCaseInputSchema = z.strictObject({
  datasetId: z.uuid().nullable(),
  newDatasetName: z.string().trim().min(DATASET_NAME_MIN_LENGTH).nullable(),
  input: z.string().trim().min(1),
  expectedOutput: z.string().trim().min(1),
  /** What makes the answer good or bad, kept with the record. */
  comment: z.string().trim().nullable(),
})

export type CreateReviewerTestCaseInputDto = z.input<typeof createReviewerTestCaseInputSchema>

/** Where a saved test case landed. */
export const createdTestCaseOutputSchema = z.object({
  datasetId: z.uuid(),
  recordId: z.uuid(),
})
