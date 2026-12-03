import {
  agentParamsSchema,
  conversationFormOutputSchema,
  formSchemaOutputSchema,
} from "@bayes-platform/chat-contracts"
import { z } from "zod"

/** The params of the routes under one session of an agent. */
export const agentSessionParamsSchema = agentParamsSchema.extend({ agentSessionId: z.uuid() })

export type AgentSessionParamsDto = z.output<typeof agentSessionParamsSchema>

/**
 * A playground conversation of the signed-in person with a conversation agent, as
 * `POST .../conversation-agent-sessions/playground` lists them. The app reads only these fields.
 */
export const conversationSessionOutputSchema = z.object({
  id: z.uuid(),
  /** The API leaves the field out until the conversation gets a title. */
  title: z.string().optional(),
  createdAt: z.number(),
  /** When the conversation last changed: its last message, or a new title. */
  updatedAt: z.number(),
  /** The forms the agents filled in during the conversation. */
  forms: z.array(conversationFormOutputSchema),
  /** Where the trace of the session reads, for who may read traces. */
  traceUrl: z.string().optional(),
  /**
   * The sub-agent the person talks to right now, while it holds the conversation. Left out
   * while the session's own agent answers.
   */
  activeAgentId: z.uuid().optional(),
})

export type ConversationSessionOutputDto = z.output<typeof conversationSessionOutputSchema>

/**
 * A playground extraction of one document by an extraction agent, as
 * `POST .../extraction-agent-sessions/playground` lists them. The app reads only these fields.
 */
export const extractionRunOutputSchema = z.object({
  id: z.uuid(),
  documentId: z.uuid(),
  documentFileName: z.string().nullable(),
  status: z.enum(["pending", "success", "failed"]),
  createdAt: z.number(),
  updatedAt: z.number(),
})

export type ExtractionRunOutputDto = z.output<typeof extractionRunOutputSchema>

/** The answer of a deleted session. */
export const deletionOutputSchema = z.object({ success: z.boolean() })

/**
 * A sub-session of a conversation: where a relay sub-agent, which the conversation's agent
 * calls as a tool, fills its own form in. The app reads the sub-agent, its form's schema and
 * what it filled in.
 */
export const conversationSubSessionOutputSchema = z.object({
  agentId: z.uuid(),
  agentName: z.string(),
  /** Left out when the sub-agent fills no form in. */
  outputJsonSchema: formSchemaOutputSchema.optional(),
  session: z.object({ forms: z.array(conversationFormOutputSchema) }),
})

export type ConversationSubSessionOutputDto = z.output<typeof conversationSubSessionOutputSchema>
