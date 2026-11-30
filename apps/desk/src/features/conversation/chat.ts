import { createChat, isFormTool } from "@bayes-platform/chat"
import {
  DeskConversationsRoutes,
  DeskDocumentsRoutes,
  TOOL_NAMES,
} from "@bayes-platform/desk-contracts"
import { msg } from "@lingui/core/macro"
import { appConfig } from "@/app/config"
import { activeLocaleOf, SPEECH_LANGUAGES } from "@/app/i18n"
import { invalidateAgentHistory } from "@/features/history"
import { invalidateMemories } from "@/features/memory"
import { apiRequest, apiStreamResponse, readServerSentEvents } from "@/lib/api-client"

/** The tools that change what the agent remembers about the person. */
const MEMORY_TOOLS: ReadonlySet<string> = new Set([TOOL_NAMES.saveMemory, TOOL_NAMES.forgetMemory])

/** The Desk's chat: its API, its settings and texts, and what the Desk refreshes when it moves. */
export const chat = createChat({
  routes: { conversation: DeskConversationsRoutes, documents: DeskDocumentsRoutes },
  api: { apiRequest, apiStreamResponse, readServerSentEvents },
  host: { name: "bayes-platform-desk", version: "1.0.0" },
  mcpAppSandboxOrigin: () => appConfig.mcpAppSandboxOrigin,
  speechLanguageOf: (locale) => SPEECH_LANGUAGES[activeLocaleOf(locale)],
  texts: {
    agentUnreachable: msg`The Desk could not reach the agent. Check your connection.`,
    newVersion: msg`A new version of the Desk is available. Reload the page.`,
    microphoneRefused: msg`The Desk may not use your microphone. Allow it in your browser, then try again.`,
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
  },
})
