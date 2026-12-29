import { ToolName } from "@bayes-platform/api-contracts"
import { Logger } from "@nestjs/common"
import { z } from "zod"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import type {
  AdditionalMetadata,
  LLMCallContext,
  LLMChatMessage,
  LLMConfig,
  LLMProvider,
} from "@/common/interfaces/llm-provider.interface"
import { userMessage as chatUserMessage, messageText } from "@/external/llm/harness"
import type { OnExecute } from "../streaming-session.types"
import type { RetrievedChunksRegistry } from "./retrieved-chunks-registry"
import { cleanFollowUpQuestions } from "./suggest-follow-up-questions.tool"

/**
 * Post-turn classification.
 *
 * Everything the platform needs to know ABOUT a reply, as opposed to what
 * the model needs to produce it, is computed after the reply by one
 * dedicated structured-output call: the session title, the session
 * categories and, when the model did not cite its sources inline, the
 * retrieved passages the reply relies on. None of this is a tool in the
 * answering loop any more (see ADR 0016): the answering model only carries
 * tools that interact with the conversation.
 *
 * The call reads a SHORT prompt of its own (the latest exchange, a few
 * earlier messages for context, the category list, the passage excerpts),
 * not the agent's system prompt, and runs at temperature 0 with the schema
 * enforced by the provider's structured-output mode. It is best-effort: the
 * user already has the reply, so a failure is logged loudly and never
 * breaks the stream.
 *
 * The results are logged under the historical tool names (Sources,
 * RecalculateConversationSessionMetadata) so persisted tool calls, the
 * activity timeline and the sources panel are unchanged.
 */

/**
 * Cap on the chunk excerpt stored in the tool-call log (and shown in the
 * sources panel). Parent chunks can be several thousand characters; the
 * panel only needs enough to identify the passage.
 */
const MAX_PARTIAL_CONTENT_LENGTH = 500
/** Passage excerpt shown to the classifier when it has to attribute sources. */
const MAX_CLASSIFIER_EXCERPT_LENGTH = 700
/** Earlier messages given to the classifier as context, and their size. */
const MAX_CONTEXT_MESSAGES = 6
const MAX_CONTEXT_MESSAGE_LENGTH = 600
const MAX_TITLE_LENGTH = 120
const MAX_CATEGORIES = 5
/** Same cap as the contract (AGENT_SESSION_CATEGORY_DESCRIPTION_MAX_LENGTH), for rows written before it. */
const MAX_CATEGORY_DESCRIPTION_LENGTH = 500

const logger = new Logger("TurnClassification")

/**
 * Persists the reported title/categories on the session. Two
 * implementations: ConversationAgentSessionsService (studio/app sessions)
 * and PublicAgentSessionsService (embed sessions) — same semantics, keyed
 * on their own session table.
 */
export type SessionMetadataRecalculator = {
  recalculateSessionMetadataFromMessages(params: {
    connectScope: RequiredConnectScope
    sessionId: string
    selectedCategoryNames: string[]
    suggestedTitle: string | null
  }): Promise<{ suggestedTitle: string | null; selectedCategoryNames: string[] }>
}

/** A category the classifier can pick, with what it covers when its author said so. */
export type ClassificationCategory = {
  name: string
  description: string | null
}

export type SessionMetadataConfig = {
  connectScope: RequiredConnectScope
  sessionId: string
  availableCategories: ClassificationCategory[]
  metadataRecalculator: SessionMetadataRecalculator
}

/**
 * What the turn-building step hands over to the post-turn step. Built by
 * ToolsService together with the tools, since both share the chunks
 * registry the lookup tool writes into.
 */
/**
 * Present when the reply comes from a sub-agent in control of the conversation
 * (handoff). The classifier then also says whether the sub-agent's part is
 * over, and summarizes it for the agent that resumes. A conclusion the
 * sub-agent already signaled with its tool is not repeated; a conclusion it
 * forgot to signal is applied from the classifier's reading of the reply.
 */
export type HandoffClassificationConfig = {
  childAgentName: string
  parentAgentName: string
  /** True when the sub-agent called concludeHandoff during this turn. */
  concludedByTool: () => boolean
  /**
   * Applies the conclusion (active agent cleared, form concluded with the
   * summary, form consolidated from the transcript with the given model).
   */
  conclude: (params: {
    summary: string
    detectedByClassifier: boolean
    llm: {
      provider: LLMProvider
      buildConfig: (systemPrompt: string) => LLMConfig
      callContext: LLMCallContext
      additionalMetadata: AdditionalMetadata
    }
  }) => Promise<void>
}

/**
 * Present when the replying agent can hand the conversation to sub-agents.
 * A model sometimes announces the hand-over in its reply ("I transfer you to
 * the questionnaire") without calling the tool: nothing happens and the user
 * answers a question nobody asked. The classifier reads the reply and names
 * the sub-agent it announced; the platform then performs the hand-over the
 * tool would have done. Not asked when a hand-over tool ran in the turn.
 */
export type AnnouncedHandoffClassificationConfig = {
  candidates: Array<{ toolName: string; agentName: string }>
  /** True when a hand-over tool ran during this turn. */
  handedOffByTool: () => boolean
  /** Performs the hand-over the reply announced (active agent set to that sub-agent). */
  handOff: (params: { toolName: string }) => Promise<void>
}

/**
 * Present when the agent suggests follow-up questions. Most models call the
 * suggestFollowUpQuestions tool themselves; small ones often answer without
 * it. The classifier then writes the questions from the exchange, so the
 * chips do not depend on the model. Not asked when the tool ran in the turn.
 */
export type FollowUpQuestionsClassificationConfig = {
  maxQuestions: number
  /** The agent author's guidance on when and how to write the questions. */
  instructions: string | null
  /** True when the agent called suggestFollowUpQuestions during this turn. */
  suggestedByTool: () => boolean
}

export type TurnClassificationContext = {
  /** Present when the sources feature is enabled for the project and the agent retrieves. */
  retrievedChunksRegistry?: RetrievedChunksRegistry
  /** Present for every conversation agent with a session to update (title; categories when configured). */
  sessionMetadata?: SessionMetadataConfig
  /** Present when the replying agent is a sub-agent in control of the conversation. */
  handoff?: HandoffClassificationConfig
  /** Present when the replying agent has handoff sub-agents. */
  announcedHandoff?: AnnouncedHandoffClassificationConfig
  /** Present when the agent suggests follow-up questions. */
  followUpQuestions?: FollowUpQuestionsClassificationConfig
  onExecute: OnExecute
}

type ResolvedSource = {
  documentId: string
  documentTitle?: string
  documentSourceType?: string
  chunks: { chunkId: string; alias: string; partialContent: string }[]
}

/**
 * Groups the cited chunks by document, in the legacy `sources` shape the
 * persistence layer and the sources panel already consume.
 */
export function resolveSources({
  chunkAliases,
  retrievedChunksRegistry,
}: {
  chunkAliases: string[]
  retrievedChunksRegistry: RetrievedChunksRegistry
}): { sources: ResolvedSource[]; unknownChunkIds: string[] } {
  const sourcesByDocumentId = new Map<string, ResolvedSource>()
  const unknownChunkIds: string[] = []

  for (const chunkAlias of [...new Set(chunkAliases)]) {
    const chunk = retrievedChunksRegistry.get(chunkAlias)
    if (!chunk) {
      unknownChunkIds.push(chunkAlias)
      continue
    }
    const source = sourcesByDocumentId.get(chunk.documentId) ?? {
      documentId: chunk.documentId,
      documentTitle: chunk.documentTitle,
      documentSourceType: chunk.documentSourceType,
      chunks: [],
    }
    source.chunks.push({
      chunkId: chunk.chunkId,
      alias: chunkAlias.trim().toLowerCase(),
      partialContent:
        chunk.content.length > MAX_PARTIAL_CONTENT_LENGTH
          ? `${chunk.content.slice(0, MAX_PARTIAL_CONTENT_LENGTH)}…`
          : chunk.content,
    })
    sourcesByDocumentId.set(chunk.documentId, source)
  }

  return { sources: [...sourcesByDocumentId.values()], unknownChunkIds }
}

/**
 * Logs the cited chunks as a Sources tool call. Returns false when nothing
 * resolved (no alias, or only unknown ones): an empty sources entry would
 * show an empty panel for nothing.
 */
async function dispatchSources({
  chunkAliases,
  retrievedChunksRegistry,
  onExecute,
}: {
  chunkAliases: string[]
  retrievedChunksRegistry: RetrievedChunksRegistry
  onExecute: OnExecute
}): Promise<boolean> {
  if (chunkAliases.length === 0) return false
  const { sources, unknownChunkIds } = resolveSources({ chunkAliases, retrievedChunksRegistry })
  if (sources.length === 0) {
    logger.warn(`cited chunk ids resolved to nothing: ${JSON.stringify(unknownChunkIds)}`)
    return false
  }
  await onExecute({
    toolName: ToolName.Sources,
    arguments: { sources, ...(unknownChunkIds.length > 0 ? { unknownChunkIds } : {}) },
  })
  return true
}

/**
 * The classifier's output schema, as JSON schema for the provider's
 * structured-output mode. Only the fields the turn needs are declared:
 * categories when the agent has some, chunkIds when passages were retrieved
 * and not cited inline. Enums carry the closed lists so a constrained
 * decoder cannot produce an unknown value.
 */
export function buildTurnClassificationSchema({
  availableCategories,
  chunkAliases,
  handoff = false,
  announcedHandoffToolNames = [],
  maxFollowUpQuestions = 0,
}: {
  availableCategories: ClassificationCategory[]
  chunkAliases: string[]
  /** Adds the hand-over fields (task concluded, summary). */
  handoff?: boolean
  /** Adds the announced hand-over field, closed on these tool names. */
  announcedHandoffToolNames?: string[]
  /** Adds the follow-up questions field, with at most this many questions. */
  maxFollowUpQuestions?: number
}): Record<string, unknown> {
  const properties: Record<string, unknown> = {
    suggestedTitle: {
      type: ["string", "null"],
      description:
        "A concise title for the whole conversation, in its language, under 80 characters. null when there is nothing to name yet (a greeting alone).",
    },
  }
  if (availableCategories.length > 0) {
    properties.categoryNames = {
      type: "array",
      items: { type: "string", enum: availableCategories.map((category) => category.name) },
      maxItems: MAX_CATEGORIES,
      description:
        "The complete set of categories that apply to the conversation as a whole, including earlier turns. Empty when none applies.",
    }
  }
  if (chunkAliases.length > 0) {
    properties.chunkIds = {
      type: "array",
      items: { type: "string", enum: chunkAliases },
      description:
        "The ids of every retrieved passage the reply actually relies on. Empty when the reply does not use them.",
    }
  }
  if (handoff) {
    properties.taskConcluded = {
      type: "boolean",
      description:
        "true when the reply ends the sub-agent's part: it gives its conclusion, says it has everything it needs, says goodbye with nothing further to ask, or asks whether to move on to something else (another questionnaire, another step) that is not its part. false when it still asks the user something about its own part or waits for an answer to it.",
    }
    properties.handoffSummary = {
      type: "string",
      description:
        "Two to four sentences, in the conversation's language, on what the sub-agent collected or answered during its whole part of the conversation, for the agent that resumes. Facts the user stated only; no advice.",
    }
  }
  if (announcedHandoffToolNames.length > 0) {
    properties.announcedHandoffTo = {
      type: ["string", "null"],
      enum: [...announcedHandoffToolNames, null],
      description:
        "The sub-agent tool whose hand-over the reply announces (it tells the user it transfers them, passes them on, or lets that sub-agent take over) while no tool ran. null when the reply announces no hand-over.",
    }
  }
  if (maxFollowUpQuestions > 0) {
    properties.followUpQuestions = {
      type: "array",
      items: { type: "string" },
      maxItems: maxFollowUpQuestions,
      description:
        "Short questions the user could send next, each written as the user would ask it, in the conversation's language. Empty when no follow-up question is relevant.",
    }
  }
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  }
}

// Lenient application-side barrier: the provider enforces the shape, this
// only guards the dispatch (a bad title must not throw away good categories).
const turnClassificationOutputSchema = z.object({
  suggestedTitle: z
    .string()
    .trim()
    .transform((title) => title.slice(0, MAX_TITLE_LENGTH))
    .nullable()
    .optional(),
  categoryNames: z.array(z.string()).optional(),
  chunkIds: z.array(z.string()).optional(),
  taskConcluded: z.boolean().optional(),
  handoffSummary: z.string().trim().optional(),
  announcedHandoffTo: z.string().nullable().optional(),
  followUpQuestions: z.array(z.string()).optional(),
})

function truncate(text: string, maxLength: number): string {
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text
}

/** The text of an LLM message (attachments, if any, are dropped). */
export function llmMessageText(message: LLMChatMessage): string {
  return messageText(message)
}

/**
 * The category list of the prompt. Names alone go on one line, as before descriptions existed.
 * As soon as one category has a description, each category gets its own line, so the model
 * reads what tells two close names apart.
 */
function describeAvailableCategories(availableCategories: ClassificationCategory[]): string {
  const hasDescriptions = availableCategories.some((category) => category.description)
  if (!hasDescriptions) {
    return `Available categories: ${availableCategories.map((category) => category.name).join(", ")}.`
  }
  const categoryLines = availableCategories.map((category) =>
    category.description
      ? `- ${category.name}: ${truncate(category.description.replace(/\s+/g, " "), MAX_CATEGORY_DESCRIPTION_LENGTH)}`
      : `- ${category.name}`,
  )
  return `Available categories, with what each one covers when its author said so:\n${categoryLines.join("\n")}\nReturn the category names exactly as written before the colon.`
}

export function buildTurnClassificationPrompt({
  earlierMessages,
  userMessage,
  answerText,
  availableCategories,
  passages,
  handoff,
  announcedHandoff,
  followUpQuestions,
}: {
  /** LLM-visible history BEFORE the latest user message. */
  earlierMessages: LLMChatMessage[]
  userMessage: string
  answerText: string
  availableCategories: ClassificationCategory[]
  passages: Array<{ alias: string; documentTitle: string; content: string }>
  handoff?: Pick<HandoffClassificationConfig, "childAgentName" | "parentAgentName">
  announcedHandoff?: Pick<AnnouncedHandoffClassificationConfig, "candidates">
  followUpQuestions?: Pick<FollowUpQuestionsClassificationConfig, "maxQuestions" | "instructions">
}): { systemPrompt: string; userContent: string } {
  const systemPrompt = [
    "You are a classifier working behind a conversational assistant. You read one exchange between a user and the assistant and return a structured report about it.",
    "You never write to the user. Base the report ONLY on the exchange shown; do not add information.",
  ].join(" ")

  const sections: string[] = []
  const context = earlierMessages
    .filter((message) => message.role === "user" || message.role === "assistant")
    .slice(-MAX_CONTEXT_MESSAGES)
    .map(
      (message) =>
        `${message.role}: ${truncate(llmMessageText(message), MAX_CONTEXT_MESSAGE_LENGTH)}`,
    )
  if (context.length > 0) {
    sections.push(`## Earlier conversation (context only)\n${context.join("\n")}`)
  }
  sections.push(`## Latest user message\n${userMessage}`)
  sections.push(`## Assistant reply\n${answerText}`)
  sections.push(
    "## Title\nSuggest a concise title for the whole conversation, in its language. Return null when the conversation is only a greeting or contains nothing to name yet.",
  )
  if (availableCategories.length > 0) {
    sections.push(
      `## Categories\n${describeAvailableCategories(availableCategories)}\nReturn the complete set of categories that apply to the conversation as a whole (earlier turns included), at most ${MAX_CATEGORIES}. Return an empty array when none applies.`,
    )
  }
  if (passages.length > 0) {
    const passageLines = passages
      .map(
        (passage) =>
          `- ${passage.alias} (${passage.documentTitle}): ${truncate(passage.content, MAX_CLASSIFIER_EXCERPT_LENGTH)}`,
      )
      .join("\n")
    sections.push(
      `## Retrieved passages\nThe assistant retrieved these passages before replying. Return the ids of every passage the reply actually relies on. Return an empty array when the reply does not use them (for example when it says the information was not found).\n${passageLines}`,
    )
  }
  if (handoff) {
    sections.push(
      `## Hand-over\nThe assistant is "${handoff.childAgentName}", a sub-agent that took the conversation over from "${handoff.parentAgentName}" for one part of it. Say whether this reply ENDS its part (taskConcluded): a conclusion, a statement that it has everything it needs, or a goodbye with nothing further to ask. A reply that still asks the user something about its own part is not a conclusion. A reply that has finished its part and asks whether to move on to something else (another questionnaire, another step) IS a conclusion: what comes next is not its task. Then summarize, in two to four sentences and in the conversation's language, what "${handoff.childAgentName}" collected or answered during its whole part, for "${handoff.parentAgentName}" (handoffSummary). Facts the user stated only.`,
    )
  }
  if (announcedHandoff && announcedHandoff.candidates.length > 0) {
    const candidateLines = announcedHandoff.candidates
      .map(
        (candidate) =>
          `- ${candidate.toolName}: hands the conversation to "${candidate.agentName}"`,
      )
      .join("\n")
    sections.push(
      `## Announced hand-over\nThe assistant can hand the conversation to these sub-agents by calling a tool, and called none in this reply:\n${candidateLines}\nIf the reply tells the user it hands them over to one of them (transfers them, passes them on, lets it take over, starts its questionnaire), return that tool name (announcedHandoffTo). Return null when the reply announces no hand-over, or only mentions a sub-agent without handing over now.`,
    )
  }
  if (followUpQuestions) {
    const authorInstructions = followUpQuestions.instructions?.trim()
    sections.push(
      `## Follow-up questions\nThe user sees these questions as buttons under the reply and sends one with a click. When it helps the user continue the conversation, return at most ${followUpQuestions.maxQuestions} short questions the user could send next (followUpQuestions), each written as the user would ask it, in the conversation's language, on one line. Do not repeat a question the reply already answers. Return an empty array when no follow-up question is relevant.${authorInstructions ? ` Instructions for these questions: ${authorInstructions}` : ""}`,
    )
  }
  return { systemPrompt, userContent: sections.join("\n\n") }
}

/**
 * Runs the post-turn step: dispatches the inline citations, then makes the
 * classification call for whatever is still missing (title/categories, and
 * sources when nothing was cited inline). Never throws.
 */
export async function runTurnClassification({
  context,
  provider,
  buildConfig,
  callContext,
  additionalMetadata,
  earlierMessages,
  userMessage,
  answerText,
  citedChunkAliases,
}: {
  context: TurnClassificationContext
  provider: LLMProvider
  /** Builds the LLM config for the classification call from its system prompt. */
  buildConfig: (systemPrompt: string, purpose?: "title-and-suggestions") => LLMConfig
  callContext: LLMCallContext
  /** The replying agent's metadata, which the classification call adds its tool name to. */
  additionalMetadata: AdditionalMetadata
  earlierMessages: LLMChatMessage[]
  userMessage: string
  answerText: string
  /** Aliases cited inline in the reply (already stripped from the text). */
  citedChunkAliases: string[]
}): Promise<void> {
  const { retrievedChunksRegistry, sessionMetadata, handoff, onExecute } = context
  // Asked only when no hand-over tool ran: the reply may have announced one.
  const announcedHandoff =
    context.announcedHandoff &&
    context.announcedHandoff.candidates.length > 0 &&
    !context.announcedHandoff.handedOffByTool()
      ? context.announcedHandoff
      : undefined
  // Asked only when the agent did not suggest questions with its tool.
  const followUpQuestions =
    context.followUpQuestions && !context.followUpQuestions.suggestedByTool()
      ? context.followUpQuestions
      : undefined
  try {
    let sourcesDispatched = false
    if (retrievedChunksRegistry && citedChunkAliases.length > 0) {
      sourcesDispatched = await dispatchSources({
        chunkAliases: citedChunkAliases,
        retrievedChunksRegistry,
        onExecute,
      })
    }

    // Sources only need the classifier when passages were retrieved and the
    // reply cited none of them inline.
    const needsSources = retrievedChunksRegistry?.hasChunks() && !sourcesDispatched
    if (!needsSources && !sessionMetadata && !handoff && !announcedHandoff && !followUpQuestions)
      return

    const passages = needsSources
      ? (retrievedChunksRegistry?.entries() ?? []).map(({ alias, chunk }) => ({
          alias,
          documentTitle: chunk.documentTitle,
          content: chunk.content,
        }))
      : []
    const availableCategories = sessionMetadata?.availableCategories ?? []
    const { systemPrompt, userContent } = buildTurnClassificationPrompt({
      earlierMessages,
      userMessage,
      answerText,
      availableCategories,
      passages,
      handoff,
      announcedHandoff,
      followUpQuestions,
    })
    const schema = buildTurnClassificationSchema({
      availableCategories,
      chunkAliases: passages.map((passage) => passage.alias),
      handoff: handoff !== undefined,
      announcedHandoffToolNames: announcedHandoff?.candidates.map(
        (candidate) => candidate.toolName,
      ),
      maxFollowUpQuestions: followUpQuestions?.maxQuestions ?? 0,
    })

    // Choose only after resolving inline citations and observing the tools.
    // Keep the usual reasoning whenever the call can assign a source or a
    // category, or decide who should answer next.
    const onlyTitleAndSuggestions =
      sessionMetadata &&
      availableCategories.length === 0 &&
      !needsSources &&
      !handoff &&
      !announcedHandoff
    const rawOutput = await provider.generateStructuredOutput({
      message: chatUserMessage(userContent),
      schema,
      config: onlyTitleAndSuggestions
        ? buildConfig(systemPrompt, "title-and-suggestions")
        : buildConfig(systemPrompt),
      callContext: {
        ...callContext,
        spanLabel: callContext.spanLabel
          ? `${callContext.spanLabel} · classification`
          : "classification",
      },
      additionalMetadata: { ...additionalMetadata, tool: { name: "turn-classification" } },
    })
    const parsed = turnClassificationOutputSchema.safeParse(rawOutput)
    if (!parsed.success) {
      logger.error(
        `classification output rejected: ${parsed.error.message} (output: ${JSON.stringify(rawOutput)})`,
      )
      return
    }

    if (needsSources && retrievedChunksRegistry) {
      await dispatchSources({
        chunkAliases: parsed.data.chunkIds ?? [],
        retrievedChunksRegistry,
        onExecute,
      })
    }

    if (handoff) {
      const concludedByTool = handoff.concludedByTool()
      if (concludedByTool || parsed.data.taskConcluded) {
        await handoff.conclude({
          summary: parsed.data.handoffSummary ?? "",
          detectedByClassifier: !concludedByTool,
          llm: { provider, buildConfig, callContext, additionalMetadata },
        })
      }
    }

    if (announcedHandoff && parsed.data.announcedHandoffTo) {
      const toolName = parsed.data.announcedHandoffTo
      if (announcedHandoff.candidates.some((candidate) => candidate.toolName === toolName)) {
        await announcedHandoff.handOff({ toolName })
      }
    }

    if (followUpQuestions) {
      const questions = cleanFollowUpQuestions(
        parsed.data.followUpQuestions ?? [],
        followUpQuestions.maxQuestions,
      )
      if (questions.length > 0) {
        // Same tool name as the agent's own call: the chats render both alike.
        await onExecute({
          toolName: ToolName.SuggestFollowUpQuestions,
          arguments: { questions, detectedByClassifier: true },
        })
      }
    }

    if (sessionMetadata) {
      const { suggestedTitle, selectedCategoryNames } =
        await sessionMetadata.metadataRecalculator.recalculateSessionMetadataFromMessages({
          connectScope: sessionMetadata.connectScope,
          sessionId: sessionMetadata.sessionId,
          selectedCategoryNames: parsed.data.categoryNames ?? [],
          suggestedTitle: parsed.data.suggestedTitle ?? null,
        })
      await onExecute({
        toolName: ToolName.RecalculateConversationSessionMetadata,
        arguments: { suggestedTitle, categoryNames: selectedCategoryNames },
      })
    }
  } catch (error) {
    logger.error(
      `turn classification failed (agent ${callContext.agentId}, session ${callContext.agentSessionId}): ${error instanceof Error ? error.message : error}`,
    )
  }
}
