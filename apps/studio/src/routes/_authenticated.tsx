import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import { ChatProvider } from "@bayes-platform/chat"
import { createFileRoute, Outlet } from "@tanstack/react-router"
import { AppShellSkeleton } from "@/components/shared/AppShellSkeleton"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { loadMe, TermsGate } from "@/features/account"
import {
  AgentCommandCenterProvider,
  loadStudioWorkspace,
  StudioAccessGate,
} from "@/features/agents"
import { chat } from "@/features/conversation"
import {
  claimAutomaticSignIn,
  hasSession,
  readLoginHint,
  SignInLoopError,
  signIn,
} from "@/lib/auth/session"

/**
 * Every page of the app but the sign-in callback: a session, the signed-in person (`GET me`), the
 * terms accepted, at least one project whose Studio they can open, then the page. A sign-in the
 * API refuses shows here, and so do the terms to accept and a person no project opens its
 * Studio to, before any page. Every page gets the host of the side panels' tabs, the command center that switches agent, for a
 * person with several, and the app's chat, which the hooks of `@bayes-platform/chat` read.
 */
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ location }) => {
    if (await hasSession()) return
    // A session the browser did not keep after a sign-in a moment ago would send the person back
    // to the provider in a loop: the app stops and explains, as the API client does.
    if (!claimAutomaticSignIn()) throw new SignInLoopError()
    await signIn({ returnTo: location.publicHref, loginHint: readLoginHint(location.searchStr) })
    // The provider's page replaces this one: wait for it rather than render the route.
    await new Promise<never>(() => {})
  },
  loader: async ({ context }) => {
    await Promise.all([loadMe(context.queryClient), loadStudioWorkspace(context.queryClient)])
  },
  pendingComponent: AppShellSkeleton,
  errorComponent: RouteErrorState,
  component: AuthenticatedLayout,
})

function AuthenticatedLayout() {
  return (
    <TermsGate>
      <StudioAccessGate>
        {/* ⌘J (Ctrl+J outside Apple systems) opens and closes the side panel, as it toggles a
        panel in a code editor: a letter, since a sign such as the period sits behind Shift on
        some keyboards, AZERTY among them. */}
        <SidePanelHostProvider shortcutKey="J">
          <AgentCommandCenterProvider>
            <ChatProvider chat={chat}>
              <Outlet />
            </ChatProvider>
          </AgentCommandCenterProvider>
        </SidePanelHostProvider>
      </StudioAccessGate>
    </TermsGate>
  )
}
