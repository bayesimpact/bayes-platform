import { ToolName } from "@bayes-platform/api-contracts"
import { z } from "zod"
import { defineTool } from "@/external/llm/harness"
import type { ToolExecutionLog } from "./tool-execution-log"

/** A chip holds one short line: a longer question is dropped. */
export const FOLLOW_UP_QUESTION_MAX_LENGTH = 200

/**
 * What the buttons hold when the reply itself asks the user something: the
 * answers to that question, then a way out, so nobody has to pick an answer
 * that does not fit. Shared by the agent's tool and by the post-turn
 * classifier, so both suggest the same thing. An answer only the user knows is
 * never suggested: the model would have to invent it.
 */
export const SUGGESTED_ANSWERS_RULE = `When the reply ends with a question to the user that has a few short possible answers, suggest these answers instead of questions: one answer per button, written as the user would say it (for example "Yes" and "No"). Suggest only answers to that question. With these answers, always fill wayOut with one more button for a user who fits none of them: "I don't know" after a yes or no question, "Other" after a list that may not cover every case. It is shown last and does not count in the maximum, so never write it among the answers. Leave wayOut empty with follow-up questions. A closing courtesy, such as "Can I help you with anything else?", is not such a question. Never suggest an answer that only the user knows, such as a name, a date or a number.`

type FollowUpSuggestionsSettings = {
  followUpSuggestionsInstructions: string | null
  followUpSuggestionsMax: number
}

/**
 * Line of the master prompt's tools section. The author's instructions come
 * last, so they can narrow when the questions are suggested.
 */
export function suggestFollowUpQuestionsInstruction({
  followUpSuggestionsInstructions,
  followUpSuggestionsMax,
}: FollowUpSuggestionsSettings): string {
  const base = `After your answer, when it helps the user continue the conversation, call ${ToolName.SuggestFollowUpQuestions} with at most ${followUpSuggestionsMax} short follow-up questions the user could send you next. Write each question as the user would ask it, in the user's language, on one line. ${SUGGESTED_ANSWERS_RULE} The suggestions are shown as buttons under your answer: write your full answer as text first, and never repeat the suggestions in your text. Do not call the tool when no suggestion is relevant.`
  const authorInstructions = followUpSuggestionsInstructions?.trim()
  return authorInstructions
    ? `${base} Instructions for these questions: ${authorInstructions}`
    : base
}

/**
 * Keeps the questions a chip can show: trimmed, non-empty, short, without
 * duplicates, and no more than the agent's maximum. The model may ignore the
 * maximum in its call, so it is enforced here instead of in the input schema
 * (a schema error would make the model retry and pay one more generation).
 * The way out comes last, on top of the maximum: it never takes the place of a
 * real answer, and it is never shown alone.
 */
export function cleanFollowUpQuestions(
  questions: string[],
  maxQuestions: number,
  wayOut?: string | null,
): string[] {
  const seen = new Set<string>()
  const cleaned: string[] = []
  for (const question of questions) {
    const trimmed = question.trim()
    const key = trimmed.toLowerCase()
    if (!trimmed || trimmed.length > FOLLOW_UP_QUESTION_MAX_LENGTH || seen.has(key)) continue
    seen.add(key)
    cleaned.push(trimmed)
    if (cleaned.length >= maxQuestions) break
  }
  const lastAnswer = wayOut?.trim()
  const canAddLastAnswer =
    lastAnswer &&
    lastAnswer.length <= FOLLOW_UP_QUESTION_MAX_LENGTH &&
    !seen.has(lastAnswer.toLowerCase())
  if (canAddLastAnswer && cleaned.length > 0) cleaned.push(lastAnswer)
  return cleaned
}

/**
 * Fire-and-forget: the suggestions (follow-up questions, or answers to the
 * question the reply asks) are stored on the assistant message as a tool call
 * (`arguments.questions`) and shown as chips by the chats. The model never
 * needs the output, so the turn stops after it and no second generation is
 * paid.
 */
export function suggestFollowUpQuestionsTool({
  followUpSuggestionsMax,
  onExecute,
  onSuggested,
}: {
  followUpSuggestionsMax: number
  onExecute: (toolExecution: ToolExecutionLog) => void | Promise<void>
  /** Called once questions were stored: the post-turn classifier then skips them. */
  onSuggested?: () => void
}) {
  return defineTool({
    name: ToolName.SuggestFollowUpQuestions,
    role: "fireAndForget",
    description: `Show the user up to ${followUpSuggestionsMax} short suggestions as buttons under your answer: follow-up questions, or the possible answers when your answer ends with a question to the user. A click sends the suggestion as the user's next message. Call it after your answer, only when a suggestion is relevant.`,
    inputSchema: z.object({
      questions: z
        .array(z.string())
        .min(1)
        .describe(
          `At most ${followUpSuggestionsMax} short questions or answers, each written as the user would say it, in the user's language.`,
        ),
      wayOut: z
        .string()
        .optional()
        .describe(
          'Only with answers to your own question: the last button, for a user who fits none of them, such as "I don\'t know" or "Other", in the user\'s language.',
        ),
    }),
    execute: async (input) => {
      const questions = cleanFollowUpQuestions(
        input.questions,
        followUpSuggestionsMax,
        input.wayOut,
      )
      if (questions.length > 0) {
        await onExecute({
          toolName: ToolName.SuggestFollowUpQuestions,
          arguments: { questions },
        })
        onSuggested?.()
      }
      return {
        role: "system" as const,
        content: "Suggestions shown to the user as buttons. Do not repeat them in your text.",
      }
    },
  })
}
