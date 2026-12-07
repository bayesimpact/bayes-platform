import {
  conversationRunInputSchema,
  conversationRunUpdateInputSchema,
} from "@bayes-platform/eval-contracts"
import { z } from "zod"
import { isRunScopeValid, runScopeShape } from "@/lib/run-scope"

/**
 * The form that starts an evaluation of a conversation agent: the version to evaluate, the judge,
 * with the rules of the route that creates the run, and how much of the dataset to ask.
 */
export const conversationRunFormSchema = z
  .object({
    versionId: z.uuid(),
    judgeModel: conversationRunInputSchema.shape.judgeModel,
    // The form holds a text, which the page sends as `null` when it is blank.
    judgeInstructions: conversationRunInputSchema.shape.judgeInstructions.unwrap(),
    // The saved instructions the person started from, none for new ones.
    judgeInstructionId: conversationRunInputSchema.shape.judgeInstructionId,
    // A text too, sent as `null` when it is blank.
    description: conversationRunInputSchema.shape.description.unwrap().unwrap(),
    ...runScopeShape,
  })
  .refine(isRunScopeValid, { path: ["limitedCount"] })

/** The form that changes the description of a run: a text, which the page sends as `null` when blank. */
export const runDescriptionFormSchema = z.object({
  description: conversationRunUpdateInputSchema.shape.description.unwrap(),
})
