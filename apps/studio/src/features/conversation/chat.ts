import { createChat, isFormTool } from "@bayes-platform/chat"
import {
  conversationParamsSchema,
  replyInputSchema,
  StudioConversationsRoutes,
  StudioDocumentsRoutes,
  TOOL_NAMES,
} from "@bayes-platform/studio-contracts"
import { msg } from "@lingui/core/macro"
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

/** The tools that change what the agent remembers about the person. */
const MEMORY_TOOLS: ReadonlySet<string> = new Set([TOOL_NAMES.saveMemory, TOOL_NAMES.forgetMemory])

/**
 * The Studio's chat, on the playground sessions: its API, its settings and texts, and what the
 * Studio refreshes when it moves.
 */
export const chat = createChat({
  routes: { conversation: StudioConversationsRoutes, documents: StudioDocumentsRoutes },
  api: { apiRequest, apiStreamResponse: streamAtChosenRevision, readServerSentEvents },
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
