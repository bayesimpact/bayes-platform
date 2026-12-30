import {
  conversationRunInputSchema,
  conversationRunUpdateInputSchema,
  weeklyTimeSchema,
} from "@bayes-platform/eval-contracts"
import { z } from "zod"
import { isRunScopeValid, runRepetitionsSchema, runScopeShape } from "@/lib/run-scope"

/**
 * The form that starts an evaluation of a conversation agent: the version to evaluate, the judge,
 * with the rules of the route that creates the run, which records of the dataset to ask (those of
 * one subset or all of them, and all of these or the first ones), and how many times to run it.
 */
export const conversationRunFormSchema = z
  .object({
    weekly: weeklyTimeSchema.nullable(),
    versionId: z.uuid(),
    judgeModel: conversationRunInputSchema.shape.judgeModel,
    // The form holds a text, which the page sends as `null` when it is blank.
    judgeInstructions: conversationRunInputSchema.shape.judgeInstructions.unwrap(),
    // The saved instructions the person started from, none for new ones.
    judgeInstructionId: conversationRunInputSchema.shape.judgeInstructionId,
    // A text too, sent as `null` when it is blank.
    description: conversationRunInputSchema.shape.description.unwrap().unwrap(),
    // The subset the run asks alone, none for the whole dataset.
    subsetId: conversationRunInputSchema.shape.subsetId.unwrap(),
    ...runScopeShape,
    repetitions: runRepetitionsSchema,
  })
  .refine(isRunScopeValid, { path: ["limitedCount"] })

/** The form that changes the description of a run: a text, which the page sends as `null` when blank. */
export const runDescriptionFormSchema = z.object({
  description: conversationRunUpdateInputSchema.shape.description.unwrap(),
})
