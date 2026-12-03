import { z } from "zod"

/** Instructions for the judge that an evaluator of the project saved, to give them again to a run. */
export const judgeInstructionOutputSchema = z.object({
  id: z.uuid(),
  content: z.string(),
  /** Who saved them: none once that person left the platform. */
  createdBy: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  createdAt: z.number(),
})

export type JudgeInstructionOutputDto = z.output<typeof judgeInstructionOutputSchema>

/** What the judge of a run is told: its prompt, the same for every run, and the saved instructions. */
export const judgeInstructionsOutputSchema = z.object({
  /** The prompt the judge always gets, which the instructions of a run add to. */
  defaultPrompt: z.string(),
  /** The instructions the project's evaluators saved, newest first. */
  instructions: z.array(judgeInstructionOutputSchema),
})

export type JudgeInstructionsOutputDto = z.output<typeof judgeInstructionsOutputSchema>

/** Saves the instructions a run gave its judge, so that another run can take them. */
export const judgeInstructionInputSchema = z.strictObject({
  evaluationConversationRunId: z.uuid(),
})

export type JudgeInstructionInputDto = z.input<typeof judgeInstructionInputSchema>
