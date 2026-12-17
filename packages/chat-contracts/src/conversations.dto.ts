import { z } from "zod"
import { agentParamsSchema, projectParamsSchema } from "./params.dto"

/** The params of the routes under one conversation. */
export const conversationParamsSchema = agentParamsSchema.extend({ agentSessionId: z.uuid() })

export type ConversationParamsDto = z.output<typeof conversationParamsSchema>

/**
 * The tools of the platform the app knows by name: it reads their calls, names them to the
 * person or refreshes what they change. An agent may call others, which keep a plain `string`.
 */
export const TOOL_NAMES = {
  lookupKnowledgeBase: "lookup_knowledge_base",
  searchResources: "search_resources",
  smartSearch: "smart_search",
  surfaceResources: "surfaceResources",
  fillForm: "fillForm",
  consolidateForm: "consolidateForm",
  concludeHandoff: "concludeHandoff",
  saveMemory: "saveMemory",
  forgetMemory: "forgetMemory",
  sources: "sources",
  recalculateConversationSessionMetadata: "recalculateConversationSessionMetadata",
  suggestFollowUpQuestions: "suggestFollowUpQuestions",
} as const

export type ToolName = (typeof TOOL_NAMES)[keyof typeof TOOL_NAMES]

/**
 * A tool an agent called while it answered. Its arguments and result depend on the tool: the
 * app reads those of a few tools with the schemas below, and ignores the others.
 */
export const toolCallOutputSchema = z.object({
  id: z.string(),
  name: z.string(),
  arguments: z.record(z.string(), z.unknown()).optional(),
  /** The raw MCP result of a tool that shows an MCP App, kept only for those tools. */
  result: z.unknown().optional(),
  /** The `ui://` resource of an MCP App the tool shows, as an interactive card. */
  mcpApp: z
    .object({
      /** Left out on the pointers saved before servers were named. */
      mcpServerId: z.string().optional(),
      resourceUri: z.string(),
    })
    .optional(),
})

/** The passages of the knowledge base a reply relied on, by document (the `sources` tool). */
export const sourcesArgumentsSchema = z.object({
  sources: z.array(
    z.object({
      documentId: z.uuid(),
      documentTitle: z.string().optional(),
      /** `webCrawl` for a page of a crawled website, which has no file to download. */
      documentSourceType: z.string().optional(),
      chunks: z.array(z.object({ chunkId: z.string(), partialContent: z.string() })),
    }),
  ),
})

export type SourcesArgumentsDto = z.output<typeof sourcesArgumentsSchema>

/** The resources of the agent's libraries a reply points to (the `surfaceResources` tool). */
export const surfaceResourcesArgumentsSchema = z.object({
  resources: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string(),
      /** A URL, or the API path of a file, which redirects to the file. */
      link: z.string(),
    }),
  ),
})

export type SurfaceResourcesArgumentsDto = z.output<typeof surfaceResourcesArgumentsSchema>

/**
 * The short questions a reply suggests the person could send next (the `suggestFollowUpQuestions`
 * tool), shown as buttons under the last reply.
 */
export const suggestFollowUpQuestionsArgumentsSchema = z.object({
  questions: z.array(z.string()),
})

export type SuggestFollowUpQuestionsArgumentsDto = z.output<
  typeof suggestFollowUpQuestionsArgumentsSchema
>

/** One message of a conversation, oldest first. `tool` messages hold tool results. */
export const conversationMessageOutputSchema = z.object({
  id: z.uuid(),
  role: z.enum(["user", "assistant", "tool"]),
  content: z.string(),
  /** Left out on the messages written before statuses existed, which are complete. */
  status: z.enum(["streaming", "completed", "aborted", "error"]).optional(),
  createdAt: z.number().optional(),
  toolCalls: z.array(toolCallOutputSchema).optional(),
  /** The file the person attached to their message. */
  attachmentDocumentId: z.uuid().optional(),
})

export type ConversationMessageOutputDto = z.output<typeof conversationMessageOutputSchema>

/** What the reply stream reads from its body: the message. */
export const replyInputSchema = z.strictObject({
  content: z.string().trim().min(1),
  /** A file uploaded through the presign route of the conversation. */
  attachmentDocumentId: z.uuid().optional(),
})

/**
 * An event of the reply stream. Each agent that speaks sends `start`, `chunk`s and `end`; a
 * sub-agent that takes over sends its own `start`. `notify_client` names a tool being called.
 */
export const replyStreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start"), messageId: z.uuid() }),
  z.object({ type: z.literal("chunk"), messageId: z.uuid(), content: z.string() }),
  z.object({ type: z.literal("notify_client"), toolName: z.string() }),
  z.object({ type: z.literal("end"), messageId: z.uuid(), fullContent: z.string() }),
  z.object({ type: z.literal("error"), messageId: z.uuid().optional(), error: z.string() }),
])

export type ReplyStreamEventDto = z.output<typeof replyStreamEventSchema>

/** The params of the routes under one message. */
export const messageParamsSchema = projectParamsSchema.extend({ agentMessageId: z.uuid() })

export type MessageParamsDto = z.output<typeof messageParamsSchema>

/** The longest report a person can write on a reply. */
export const MESSAGE_FEEDBACK_MAX_LENGTH = 2000

/** A thumbs-up on one of the agent's replies, or a problem the person reports with it. */
export const messageFeedbackRatingSchema = z.enum(["positive", "negative"])

/** The text a person writes about one of the agent's replies. */
export const messageFeedbackContentSchema = z.string().trim().max(MESSAGE_FEEDBACK_MAX_LENGTH)

/** What the person says of one of the agent's replies. A thumbs-up needs no text, a report does. */
export const messageFeedbackInputSchema = z
  .strictObject({
    rating: messageFeedbackRatingSchema,
    content: messageFeedbackContentSchema.optional(),
  })
  .refine((feedback) => feedback.rating === "positive" || Boolean(feedback.content), {
    path: ["content"],
    message: "A report needs a text",
  })

export type MessageFeedbackInputDto = z.input<typeof messageFeedbackInputSchema>

/** The files a person can attach to a message. */
export const ATTACHMENT_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
] as const

/** The largest file a person can attach, as apps/web allows it. */
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024

/** The file to attach, before its upload. */
export const presignAttachmentInputSchema = z.strictObject({
  fileName: z.string().min(1),
  mimeType: z.enum(ATTACHMENT_MIME_TYPES),
  size: z.number().int().positive().max(ATTACHMENT_MAX_BYTES),
})

/** Where to upload the file: a signed URL, valid 15 minutes, that takes a PUT of its bytes. */
export const presignAttachmentOutputSchema = z.object({
  attachmentDocumentId: z.uuid(),
  uploadUrl: z.url(),
})

/** The params of the routes under one attachment of a conversation. */
export const attachmentParamsSchema = conversationParamsSchema.extend({
  attachmentDocumentId: z.uuid(),
})

/**
 * The domains an MCP App declares in its resource metadata (`_meta.ui.csp`): the app builds the
 * card's Content Security Policy from them.
 */
const mcpAppCspSchema = z.object({
  connectDomains: z.array(z.string()).optional(),
  resourceDomains: z.array(z.string()).optional(),
  frameDomains: z.array(z.string()).optional(),
  baseUriDomains: z.array(z.string()).optional(),
})

/** The current HTML of an MCP App a conversation's replies show. */
export const mcpAppHtmlOutputSchema = z.object({
  mcpServerId: z.string(),
  resourceUri: z.string(),
  html: z.string(),
  // Left out by the API, not null, when the app declares no domain: the strictest policy applies.
  csp: mcpAppCspSchema.optional(),
})

export type McpAppHtmlOutputDto = z.output<typeof mcpAppHtmlOutputSchema>

/**
 * How far an MCP App got before its card failed, as the host that runs it says
 * (`McpAppFailureStep` of `@bayes-platform/mcp-app-host`): the install's sandbox origin cannot be
 * used, the sandbox page never ran, or the app did not finish its handshake.
 */
export const mcpAppFailureStepSchema = z.enum(["configuration", "sandbox", "app"])

/**
 * What answered when the browser asked the sandbox origin for its page, after a frame failed to
 * load it (`McpAppSandboxProbe` of `@bayes-platform/mcp-app-host`): the sandbox page, something
 * else, or nothing.
 */
export const mcpAppSandboxProbeSchema = z.enum(["sandbox_page", "other_answer", "no_answer"])

/**
 * What a browser saw when the card of an MCP App could not render: raw signals, from which the
 * API works out a probable cause. The tool call names the card, and its MCP server is read from
 * the conversation, never taken from the browser.
 */
export const mcpAppFailureInputSchema = z.strictObject({
  toolCallId: z.string().min(1).max(200),
  step: mcpAppFailureStepSchema,
  /** Left out when no sandbox origin was asked: the step is not `sandbox`, or the install has none. */
  probe: mcpAppSandboxProbeSchema.optional(),
  /** Whether the browser said it was online when the card failed. */
  isOnline: z.boolean(),
  /** The origin that was to serve the sandbox, when the install has one. */
  sandboxOrigin: z.url().max(300).optional(),
})

export type McpAppFailureInputDto = z.input<typeof mcpAppFailureInputSchema>

/** A field of a form, as the agent's form schema describes it. */
const formFieldSchemaSchema = z.object({
  type: z.string().optional(),
  description: z.string().optional(),
})

/** The schema of the form an agent fills in during a conversation. */
export const formSchemaOutputSchema = z.object({
  properties: z.record(z.string(), formFieldSchemaSchema),
  /** The order to show the fields in; the properties' order otherwise. */
  propertyOrdering: z.array(z.string()).optional(),
})

/**
 * The form one agent fills in during a conversation, from what the person tells it: the
 * conversation's agent, or a sub-agent it handed the conversation to.
 */
export const conversationFormOutputSchema = z.object({
  agentId: z.uuid(),
  agentName: z.string().optional(),
  status: z.enum(["in_progress", "concluded"]),
  state: z.record(z.string(), z.unknown()),
  /** Left out when the agent does not fill a form in. */
  outputJsonSchema: formSchemaOutputSchema.optional(),
  updatedAt: z.number(),
})

export type ConversationFormOutputDto = z.output<typeof conversationFormOutputSchema>
