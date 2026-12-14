import {
  type MessageFeedbackOutputDto,
  messageFeedbackOutputSchema,
} from "@bayes-platform/studio-contracts"
import { daysAgo } from "./invitations.factory"

/** A feedback on a reply of an agent, a reported problem unless told otherwise. */
export function buildMessageFeedback(
  overrides: Partial<MessageFeedbackOutputDto> = {},
): MessageFeedbackOutputDto {
  return messageFeedbackOutputSchema.parse({
    id: crypto.randomUUID(),
    userId: crypto.randomUUID(),
    agentSessionId: crypto.randomUUID(),
    agentMessageId: crypto.randomUUID(),
    agentMessageContent: "The **Pro** plan costs 20 per seat, each month.",
    rating: "negative",
    content: "The price is the yearly one, not the monthly one.",
    createdAt: daysAgo(1),
    ...overrides,
  })
}
