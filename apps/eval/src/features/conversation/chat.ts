import { createChat, isFormTool } from "@caseai-connect/chat"
import { EvalConversationsRoutes, EvalDocumentsRoutes } from "@caseai-connect/eval-contracts"
import { msg } from "@lingui/core/macro"
import { appConfig } from "@/app/config"
import { activeLocaleOf, SPEECH_LANGUAGES } from "@/app/i18n"
import { apiRequest, apiStreamResponse, readServerSentEvents } from "@/lib/api-client"
import { invalidateTesterSession } from "@/lib/tester-session-keys"

/** Evaluation's chat: its API, its settings and texts, and what the app refreshes when it moves. */
export const chat = createChat({
  routes: { conversation: EvalConversationsRoutes, documents: EvalDocumentsRoutes },
  api: { apiRequest, apiStreamResponse, readServerSentEvents },
  host: { name: "caseai-connect-eval", version: "1.0.0" },
  mcpAppSandboxOrigin: () => appConfig.mcpAppSandboxOrigin,
  speechLanguageOf: (locale) => SPEECH_LANGUAGES[activeLocaleOf(locale)],
  texts: {
    agentUnreachable: msg`Evaluation could not reach the agent. Check your connection.`,
    newVersion: msg`A new version of Evaluation is available. Reload the page.`,
    microphoneRefused: msg`Evaluation may not use your microphone. Allow it in your browser, then try again.`,
  },
  onToolCalled(queryClient, conversation, toolName) {
    // A form the agent fills in shows its new answers while the reply goes on.
    if (isFormTool(toolName)) invalidateTesterSession(queryClient, conversation.agentSessionId)
  },
  onReplySettled(queryClient, conversation) {
    // A form may have changed in the last tool call of the reply.
    invalidateTesterSession(queryClient, conversation.agentSessionId)
  },
})
