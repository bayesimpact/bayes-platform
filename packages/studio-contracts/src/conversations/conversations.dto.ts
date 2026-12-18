import { replyInputSchema } from "@bayes-platform/chat-contracts"
import { z } from "zod"
import { queryNumberSchema } from "../common/query-number"

/**
 * What starts a playground conversation. Both fields are optional: without a revision, the API
 * greets with the agent's newest settings, its draft first.
 */
export const createConversationInputSchema = z.strictObject({
  /** The settings revision the conversation greets with. */
  agentSettingsRevision: z.number().int().optional(),
  /**
   * The values of the `{{variables}}` the revision's instructions declare. A declared variable
   * without a value takes the revision's default; with neither, the API answers 400.
   */
  variables: z.record(z.string(), z.string()).optional(),
})

export type CreateConversationInputDto = z.input<typeof createConversationInputSchema>

/** A playground conversation the app just started. */
export const createdConversationOutputSchema = z.object({ id: z.uuid() })

/**
 * The settings revision that wrote a message of a playground conversation, which the chat's own
 * schema of a message leaves out: no other app shows it.
 */
export const messageRevisionOutputSchema = z.object({
  id: z.uuid(),
  /** Left out on a message no agent wrote, such as the person's. */
  agentRevision: z.number().optional(),
  /** The agent that wrote the message: a sub-agent's id on a reply it wrote itself. */
  agentId: z.uuid().optional(),
})

export type MessageRevisionOutputDto = z.output<typeof messageRevisionOutputSchema>

/**
 * A message of a playground conversation, with the settings revision its reply must run with.
 * Without one, the API runs the agent's newest settings, its draft first.
 */
export const playgroundReplyInputSchema = replyInputSchema.extend({
  agentSettingsRevision: z.number().int().optional(),
})

/**
 * The settings revision whose voice the playground uses, in the query of its speech routes: the
 * dictation and the reading aloud follow the version the person chose, as the replies do.
 * Without one, the API takes the agent's newest settings, its draft first.
 */
export const playgroundSpeechQuerySchema = z.strictObject({
  agentSettingsRevision: queryNumberSchema(z.number().int()).optional(),
})
