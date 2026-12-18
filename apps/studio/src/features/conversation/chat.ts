import { createChat, isFormTool } from "@bayes-platform/chat"
import {
  type AgentParamsDto,
  type AnySchemaRoute,
  agentParamsSchema,
  conversationParamsSchema,
  replyInputSchema,
  StudioConversationsRoutes,
  StudioDocumentsRoutes,
  TOOL_NAMES,
} from "@bayes-platform/studio-contracts"
import { msg } from "@lingui/core/macro"
import type { QueryClient } from "@tanstack/react-query"
import { appConfig } from "@/app/config"
import { activeLocaleOf, SPEECH_LANGUAGES } from "@/app/i18n"
import { invalidateAgentHistory } from "@/features/history"
import { invalidateMemories } from "@/features/memory"
import { apiRequest, apiStreamResponse, readServerSentEvents } from "@/lib/api-client"
import { playgroundKeys } from "./api/keys"
import { chosenRevisionOf } from "./playground-version"

/**
 * Opens a stream as the app's API client does. The reply of a conversation goes to the
 * playground's own route, with the settings revision the person chose for the agent: the chat
 * knows nothing of a revision, so the app adds it where the request leaves. With no choice, no
 * revision is sent and the API runs the agent's newest settings, its draft first.
 */
const streamAtChosenRevision: typeof apiStreamResponse = (route, options) => {
  if (route.path !== StudioConversationsRoutes.streamReply.path)
    return apiStreamResponse(route, options)
  // The chat gives the conversation as it holds it, which may carry more than the route's params.
  const params = conversationParamsSchema.strip().parse(options.params)
  const reply = replyInputSchema.parse(options.body)
  return apiStreamResponse(StudioConversationsRoutes.streamReplyAtRevision, {
    params,
    body: { ...reply, agentSettingsRevision: chosenRevisionOf(params.agentId) },
    signal: options.signal,
  })
}

/**
 * Each speech route of the chat, and the playground's route at the same path that adds the
 * settings revision to the query.
 */
const SPEECH_ROUTES_AT_REVISION = new Map<AnySchemaRoute, AnySchemaRoute>([
  [
    StudioConversationsRoutes.getSpeechAvailability,
    StudioConversationsRoutes.getSpeechAvailabilityAtRevision,
  ],
  [StudioConversationsRoutes.presignSpeech, StudioConversationsRoutes.presignSpeechAtRevision],
  [
    StudioConversationsRoutes.transcribeSpeech,
    StudioConversationsRoutes.transcribeSpeechAtRevision,
  ],
  [
    StudioConversationsRoutes.getReplySpeechUrl,
    StudioConversationsRoutes.getReplySpeechUrlAtRevision,
  ],
])

/** What the chat gives `apiRequest`, seen without the types of each route. */
type AnyRequest = (
  route: AnySchemaRoute,
  options?: { params?: Record<string, unknown>; query?: Record<string, unknown> },
) => Promise<unknown>

/**
 * Calls an endpoint as the app's API client does. The dictation and the reading aloud go to the
 * playground's own routes, with the settings revision the person chose for the agent, as a reply
 * does: the voice is the one of the version the playground runs. With no choice, no revision is
 * sent and the API takes the agent's newest settings, its draft first.
 */
const requestAtChosenRevision: AnyRequest = (route, options) => {
  const routeAtRevision = SPEECH_ROUTES_AT_REVISION.get(route)
  const request = apiRequest as AnyRequest
  if (!routeAtRevision) return request(route, options)
  // Every speech route sits under the agent: its params name it.
  const { agentId } = agentParamsSchema.strip().parse(options?.params)
  return request(routeAtRevision, {
    ...options,
    query: { agentSettingsRevision: chosenRevisionOf(agentId) },
  })
}

/**
 * Reads again which voice the playground of an agent offers: it follows the version the
 * playground runs, which a choice in the version select or a change of the settings moves.
 */
export function invalidateSpeechAvailability(queryClient: QueryClient, agent: AgentParamsDto) {
  return queryClient.invalidateQueries({
    queryKey: chat.speechAvailabilityQueryOptions(agent).queryKey,
  })
}

/** The tools that change what the agent remembers about the person. */
const MEMORY_TOOLS: ReadonlySet<string> = new Set([TOOL_NAMES.saveMemory, TOOL_NAMES.forgetMemory])

/**
 * The Studio's chat, on the playground sessions: its API, its settings and texts, and what the
 * Studio refreshes when it moves.
 */
export const chat = createChat({
  routes: { conversation: StudioConversationsRoutes, documents: StudioDocumentsRoutes },
  api: {
    // Safe: the wrapper hands each route its own options, and the playground's route of a speech
    // route reads the same params and body, with a revision in the query.
    apiRequest: requestAtChosenRevision as typeof apiRequest,
    apiStreamResponse: streamAtChosenRevision,
    readServerSentEvents,
  },
  host: { name: "bayes-platform-studio", version: "1.0.0" },
  mcpAppSandboxOrigin: () => appConfig.mcpAppSandboxOrigin,
  speechLanguageOf: (locale) => SPEECH_LANGUAGES[activeLocaleOf(locale)],
  texts: {
    agentUnreachable: msg`The Studio could not reach the agent. Check your connection.`,
    newVersion: msg`A new version of the Studio is available. Reload the page.`,
    microphoneRefused: msg`The Studio may not use your microphone. Allow it in your browser, then try again.`,
  },
  onToolCalled(queryClient, conversation, toolName) {
    // A form the agent fills in shows its new answers while the reply goes on.
    if (isFormTool(toolName)) void invalidateAgentHistory(queryClient, conversation.agentId)
    // A fact the agent saves or forgets shows in its memory at once.
    if (MEMORY_TOOLS.has(toolName)) void invalidateMemories(queryClient, conversation.agentId)
  },
  onReplySettled(queryClient, conversation) {
    // The history gets the conversation's new title.
    void invalidateAgentHistory(queryClient, conversation.agentId)
    // The new reply gets the version that wrote it.
    void queryClient.invalidateQueries({
      queryKey: playgroundKeys.messageRevisions(conversation.agentSessionId),
    })
  },
})
