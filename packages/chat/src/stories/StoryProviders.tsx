import { SidebarProvider } from "@bayes-platform/app-ui/components/sidebar"
import { Toaster } from "@bayes-platform/app-ui/components/sonner"
import { i18n } from "@lingui/core"
import { I18nProvider } from "@lingui/react"
import { QueryClientProvider } from "@tanstack/react-query"
import { type ReactNode, useState } from "react"
import { ChatProvider } from "../ChatProvider"
import { createTestChat, createTestQueryClient } from "../test/test-chat"

export type StoryProvidersProps = {
  children: ReactNode
}

/**
 * What an app gives the chat around it, afresh for each story: the language of the toolbar, a
 * cache of its own on the mocked API, whose queries do not retry, the chat on the routes of the
 * test kit, the sidebar a side panel folds, and the toasts of the feedback and the files.
 */
export function StoryProviders({ children }: StoryProvidersProps) {
  const [queryClient] = useState(createTestQueryClient)
  const [chat] = useState(() => createTestChat())
  return (
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <ChatProvider chat={chat}>
          <SidebarProvider className="min-h-0">{children}</SidebarProvider>
          <Toaster />
        </ChatProvider>
      </QueryClientProvider>
    </I18nProvider>
  )
}
