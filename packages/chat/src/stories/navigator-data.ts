import { annotationLine } from "../annotation"
import type { ChatMessage } from "../chat-messages"
import { taskCheckLine } from "../task-checks"
import { buildReply, buildUserMessage, SHORT_REPLY, storyId } from "./story-data"

// The conversations of the navigator's stories: the person's messages, each followed by a reply.

/** A person's message and the reply to it, with ids of their own. */
function exchange(number: number, question: string, userOverrides: Partial<ChatMessage> = {}) {
  return [
    buildUserMessage(question, { id: storyId(1000 + number * 2), ...userOverrides }),
    buildReply(SHORT_REPLY, { id: storyId(1001 + number * 2) }),
  ]
}

/** A conversation of the questions given, in their order. */
export function conversationOf(questions: string[]): ChatMessage[] {
  return questions.flatMap((question, index) => exchange(index, question))
}

export const TWO_QUESTIONS = ["Which plan should I pick?", "How do I change my plan?"]

export const MANY_QUESTIONS = [
  "Which plan should I pick for a team of five?",
  "How do I change my plan?",
  "Can I pause my plan for a month?",
  "What happens to my invoices when I upgrade in the middle of the month, and do I get a credit?",
  "How fast does priority support answer?",
  "Can I pay by bank transfer?",
  "Is there a discount for a yearly plan?",
  "How do I cancel?",
]

/**
 * Messages whose line comes from what they hold: a quoted passage and code read as plain text,
 * a file alone reads its name, ticked tasks alone read their text, and a message with nothing to
 * name it is left out.
 */
export function messagesOfEveryKind(): ChatMessage[] {
  const replyId = storyId(1001)
  return [
    ...exchange(0, "Which plan should I pick?"),
    ...exchange(1, annotationLine("Pro plan", "Is it per seat?", { replyId, occurrence: 1 })),
    ...exchange(2, "Why does `seats: 5` fail in the API?"),
    ...exchange(3, "", {
      attachment: { documentId: storyId(1100), fileName: "invoice-march.pdf" },
    }),
    ...exchange(
      4,
      [
        taskCheckLine({ replyId, item: 1, isChecked: true, text: "Open the Billing tab" }),
        taskCheckLine({ replyId, item: 2, isChecked: true, text: "Pick the Pro plan" }),
      ].join("\n"),
    ),
    ...exchange(5, ""),
  ]
}
