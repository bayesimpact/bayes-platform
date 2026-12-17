import { Toaster } from "@bayes-platform/app-ui/components/sonner"
import { QueryClientProvider } from "@tanstack/react-query"
import type { ReactElement } from "react"
import type { Chat } from "../api/create-chat"
import { renderWithI18n } from "./render-with-i18n"
import { createTestQueryClient } from "./test-chat"

/** The params of a conversation that exists nowhere, for a component that only sends requests. */
export function randomConversationParams() {
  return {
    organizationId: crypto.randomUUID(),
    projectId: crypto.randomUUID(),
    agentId: crypto.randomUUID(),
    agentSessionId: crypto.randomUUID(),
  }
}

/** Renders a component with a query client that never retries, as `renderWithI18n` does, and its toasts. */
export function renderWithQueryClient(ui: ReactElement, chat?: Chat) {
  return renderWithI18n(
    <QueryClientProvider client={createTestQueryClient()}>
      {ui}
      <Toaster />
    </QueryClientProvider>,
    chat,
  )
}
