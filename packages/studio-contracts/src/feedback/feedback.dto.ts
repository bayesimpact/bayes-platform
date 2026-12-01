import { z } from "zod"

/**
 * A feedback a person left on a reply of an agent: a thumb up, or a report of a problem with what
 * they wrote about it. The app reads only these fields.
 */
export const messageFeedbackOutputSchema = z.object({
  id: z.uuid(),
  /** Who left the feedback. */
  userId: z.string(),
  agentSessionId: z.string(),
  agentMessageId: z.uuid(),
  /** The reply the feedback is about. */
  agentMessageContent: z.string(),
  /** Where the trace of the reply's session reads, for who may read traces. */
  traceUrl: z.string().optional(),
  rating: z.enum(["positive", "negative"]),
  /** What the person wrote: empty on most thumbs up. */
  content: z.string(),
  createdAt: z.number(),
})

export type MessageFeedbackOutputDto = z.output<typeof messageFeedbackOutputSchema>

/** The feedback on the replies of an agent, as `GET .../agents/:agentId/feedbacks` returns it. */
export const messageFeedbacksOutputSchema = z.object({
  feedbacks: z.array(messageFeedbackOutputSchema),
})
