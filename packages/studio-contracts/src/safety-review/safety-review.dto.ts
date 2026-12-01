import { agentParamsSchema } from "@bayes-platform/chat-contracts"
import { z } from "zod"

/** The params of the route that opens one session of an agent for a safety review. */
export const reviewedSessionParamsSchema = agentParamsSchema.extend({ agentSessionId: z.uuid() })

/** How a conversation was held: live in the app, in the playground, or by a tester of a campaign. */
const conversationSessionTypeSchema = z.enum(["live", "playground", "review_campaign_tester"])

/** The channel of a public session: the embedded widget, or an installed app. */
const publicChannelSchema = z.enum(["embed", "app"])

/** A message of a session read for a safety review. */
export const reviewedMessageOutputSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant", "tool"]),
  content: z.string(),
  /** Left out on the messages written before statuses existed, which are complete. */
  status: z.enum(["streaming", "completed", "aborted", "error"]).optional(),
  /** The tools the agent called in this turn, in the order it called them. */
  toolNames: z.array(z.string()),
  createdAt: z.number(),
})

/**
 * A session of an agent, whoever had it, opened by its id for a safety review: a conversation of
 * the app, of the playground or of a campaign, a public session, or an extraction.
 */
export const reviewedSessionOutputSchema = z.object({
  sessionId: z.string(),
  kind: z.enum(["conversation", "public", "extraction"]),
  /** Conversations and extractions only: a public session has no type. */
  type: conversationSessionTypeSchema.optional(),
  /** Public sessions only. */
  channel: publicChannelSchema.optional(),
  /** Public sessions only, when the page that embeds the agent set one. */
  externalVisitorId: z.string().optional(),
  /** Extractions only: their messages are always empty. */
  extraction: z
    .object({
      status: z.enum(["pending", "success", "failed"]),
      documentTitle: z.string(),
      result: z.record(z.string(), z.unknown()).optional(),
      errorCode: z.string().optional(),
    })
    .optional(),
  title: z.string().optional(),
  /** Whether another agent started the session by delegating to this one. */
  isSubSession: z.boolean(),
  /** Whether the retention policy already emptied the session's content. */
  isPurged: z.boolean(),
  createdAt: z.number(),
  messages: z.array(reviewedMessageOutputSchema),
})

export type ReviewedSessionOutputDto = z.output<typeof reviewedSessionOutputSchema>

/** The `categoryId` that lists the sessions no category tagged. */
export const UNCATEGORIZED_REVIEW_CATEGORY = "uncategorized" as const

/** The sessions a page of the review list shows at once. */
export const REVIEW_SESSIONS_PAGE_SIZE = 20

/** A whole number of the query, sent as text. An empty text is refused: `Number("")` is 0. */
const queryNumberSchema = (numberSchema: z.ZodNumber) =>
  z.codec(z.string().trim().min(1), numberSchema, {
    decode: (text) => Number(text),
    encode: (value) => String(value),
  })

/** A page of the sessions a category tagged. Pages count from 1. */
export const reviewSessionsQuerySchema = z.strictObject({
  /** A category of the project, or `uncategorized`. */
  categoryId: z.string(),
  page: queryNumberSchema(z.number().int().min(1)),
  limit: queryNumberSchema(z.number().int().min(1).max(100)),
})

/** A row of the review list: a session to open, with no content of its own. */
export const reviewSessionRowOutputSchema = z.object({
  sessionId: z.string(),
  kind: z.enum(["conversation", "public"]),
  /** Conversations only. */
  conversationType: conversationSessionTypeSchema.optional(),
  isSubSession: z.boolean(),
  /** Public sessions only. */
  channel: publicChannelSchema.optional(),
  createdAt: z.number(),
})

export type ReviewSessionRowOutputDto = z.output<typeof reviewSessionRowOutputSchema>

export const reviewSessionsOutputSchema = z.object({
  sessions: z.array(reviewSessionRowOutputSchema),
  total: z.number(),
  page: z.number(),
  limit: z.number(),
})

export type ReviewSessionsOutputDto = z.output<typeof reviewSessionsOutputSchema>
