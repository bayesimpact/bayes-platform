import type { MessageFeedbackOutputDto } from "@bayes-platform/studio-contracts"

/** What a feedback says of a reply: that it was good, or that it has a problem. */
export type FeedbackRating = MessageFeedbackOutputDto["rating"]

/** A reply of the agent, with everything people said of it. */
export type ReplyFeedback = {
  agentMessageId: string
  agentSessionId: string
  /** The reply itself. */
  content: string
  /** Where the trace of the reply's session reads, when the API gave it. */
  traceUrl: string | undefined
  /** The feedback on the reply, in the order the API gives it. */
  feedbacks: MessageFeedbackOutputDto[]
}

/**
 * The feedback by reply, so a reply several people spoke of shows once, with what each said.
 * The replies keep the order of their first feedback.
 */
export function groupFeedbackByReply(feedbacks: MessageFeedbackOutputDto[]): ReplyFeedback[] {
  const replies = new Map<string, ReplyFeedback>()
  for (const feedback of feedbacks) {
    const reply = replies.get(feedback.agentMessageId)
    if (reply) {
      reply.feedbacks.push(feedback)
      reply.traceUrl = reply.traceUrl ?? feedback.traceUrl
      continue
    }
    replies.set(feedback.agentMessageId, {
      agentMessageId: feedback.agentMessageId,
      agentSessionId: feedback.agentSessionId,
      content: feedback.agentMessageContent,
      traceUrl: feedback.traceUrl,
      feedbacks: [feedback],
    })
  }
  return [...replies.values()]
}

/** How many feedbacks say each thing. */
export function countFeedbackByRating(
  feedbacks: MessageFeedbackOutputDto[],
): Record<FeedbackRating, number> {
  const negative = feedbacks.filter((feedback) => feedback.rating === "negative").length
  return { negative, positive: feedbacks.length - negative }
}

/** The feedback that says one thing, or all of it while the person kept none. */
export function keepFeedbackRating(
  feedbacks: MessageFeedbackOutputDto[],
  rating: FeedbackRating | undefined,
): MessageFeedbackOutputDto[] {
  return rating ? feedbacks.filter((feedback) => feedback.rating === rating) : feedbacks
}
