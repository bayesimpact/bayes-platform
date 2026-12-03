import {
  type JudgeInstructionOutputDto,
  judgeInstructionOutputSchema,
} from "@bayes-platform/eval-contracts"
import { daysAgo } from "./review-campaigns.factory"

/** Saved instructions for the judge of a project's runs. */
export type JudgeInstructionRecord = {
  projectId: string
  instruction: JudgeInstructionOutputDto
}

/** The prompt the judge always gets, as the API words it. */
export const JUDGE_DEFAULT_PROMPT = `You are a rating agent. Your job is to evaluate a string value and return a score from 0 to 5.
The string value is '%value'.
The instructions to do the rating are '%ratingInstructions'.
You have to consider the '%ratingInstructions' and only them to evaluate the '%value'.
Your rating rules are the following:
   - return a value between 0 and 5, step 1
   - 5 is the maximum and signify that the '%value' completely satisfies the '%ratingInstructions'.
   - 0 signifies that the '%value' is fully far away the '%ratingInstructions'.
Additional judge instructions may be provided in '%judgeInstructions'; apply them on top of the '%ratingInstructions' when rating.

<%ratingInstructions>
{expected output of the record}
</%ratingInstructions>
<%judgeInstructions>
{instructions for the judge}
</%judgeInstructions>
<%value>
{answer of the agent}
</%value>

return only the rating value (0 to 5), no sentence`

/** Saved instructions, checked against the contract. */
export function buildJudgeInstruction(
  projectId: string,
  overrides: Partial<JudgeInstructionOutputDto> = {},
): JudgeInstructionRecord {
  return {
    projectId,
    instruction: judgeInstructionOutputSchema.parse({
      id: crypto.randomUUID(),
      content: "Accept an answer that names the right plan, whatever its wording.",
      createdBy: { id: crypto.randomUUID(), name: "Alex Example" },
      createdAt: daysAgo(1),
      ...overrides,
    }),
  }
}

/** The instructions the evaluators of the main project saved, newest first. */
export function buildPricingJudgeInstructions(projectId: string): JudgeInstructionRecord[] {
  return [
    buildJudgeInstruction(projectId, {
      content:
        "Penalize an answer that is not in the language of the question.\nGive 0 to an answer that invents a price.",
      createdBy: { id: crypto.randomUUID(), name: "Sam Rivera" },
      createdAt: daysAgo(2),
    }),
    buildJudgeInstruction(projectId, {
      content:
        "Only grade the facts: ignore the tone, the length and the formatting of the answer.",
      createdAt: daysAgo(5),
    }),
    buildJudgeInstruction(projectId, {
      content:
        "An answer that sends the customer to the support team instead of answering gets 2 at most.",
      createdBy: null,
      createdAt: daysAgo(30),
    }),
  ]
}
