import { HeaderActionsContext } from "@bayes-platform/app-ui/compositions/header-actions-context"
import { SidePanelHost } from "@bayes-platform/app-ui/compositions/SidePanelHost"
import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import { SidePanelHostToggle } from "@bayes-platform/app-ui/compositions/SidePanelHostToggle"
import { type ReactNode, Suspense, useState } from "react"
import { ConversationSkeleton } from "../components/ConversationSkeleton"
import { AGENT_NAME } from "./story-data"

export type ConversationFrameProps = {
  children: ReactNode
}

/**
 * The page of an app around a conversation, as the Desk draws it: a bar on top whose end holds
 * the page's actions, then the side panel's button, the conversation in the rest of the window,
 * its skeleton while the messages load, and the side panel's host beside it, whose tabs hold the
 * chat's panels and the app's.
 */
export function ConversationFrame({ children }: ConversationFrameProps) {
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null)
  return (
    <SidePanelHostProvider>
      <HeaderActionsContext value={actionsSlot}>
        <div className="flex h-svh w-full bg-background text-foreground">
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
              <span className="font-medium">{AGENT_NAME}</span>
              <div ref={setActionsSlot} className="ml-auto flex items-center gap-1" />
              <SidePanelHostToggle />
            </header>
            <main className="flex min-h-0 flex-1">
              <Suspense fallback={<ConversationSkeleton />}>{children}</Suspense>
            </main>
          </div>
          <SidePanelHost />
        </div>
      </HeaderActionsContext>
    </SidePanelHostProvider>
  )
}
