import type { ApiClient, readServerSentEvents } from "@bayes-platform/api-client"
import type {
  ConversationParamsDto,
  ConversationRoutes,
  DocumentsRoutes,
} from "@bayes-platform/chat-contracts"
import type { McpAppMountOptions, McpAppSandboxSource } from "@bayes-platform/mcp-app-host"
import type { MessageDescriptor } from "@lingui/core"
import type { QueryClient } from "@tanstack/react-query"

/** The API client an app gives its chat: its calls, and the reader of the streams it opens. */
export type ChatApi = Pick<ApiClient, "apiRequest" | "apiStreamResponse"> & {
  readServerSentEvents: typeof readServerSentEvents
}

/** The texts that name the app, as messages of the app's catalog. */
export type ChatTexts = {
  /** A reply the app could not reach the agent for. */
  agentUnreachable: MessageDescriptor
  /** A reply the app could not read: a new version of the app is out. */
  newVersion: MessageDescriptor
  /** The browser refuses the microphone to the app. */
  microphoneRefused: MessageDescriptor
}

/**
 * What an app gives its chat: where the API is, its settings, the texts that name it, and what
 * the app does when the chat moves.
 */
export type ChatOptions = {
  routes: { conversation: ConversationRoutes; documents: DocumentsRoutes }
  api: ChatApi
  /** How the app names itself to an MCP App, at the handshake. */
  host: McpAppMountOptions["hostInfo"]
  /** The template of the origin MCP Apps run on, as the app's configuration gives it. */
  mcpAppSandboxOrigin: () => McpAppSandboxSource["template"]
  /** The speech language of dictation for a language of the app (Lingui's `i18n.locale`). */
  speechLanguageOf: (locale: string) => string
  texts: ChatTexts
  /**
   * Called each time the stream of a reply names a tool the agent calls. It runs synchronously,
   * and a promise it returns is not awaited.
   */
  onToolCalled?: (
    queryClient: QueryClient,
    conversation: ConversationParamsDto,
    toolName: string,
  ) => void
  /**
   * Called once when a turn is over: its reply ended, failed or was stopped. It runs
   * synchronously, and a promise it returns is not awaited.
   */
  onReplySettled?: (queryClient: QueryClient, conversation: ConversationParamsDto) => void
}
