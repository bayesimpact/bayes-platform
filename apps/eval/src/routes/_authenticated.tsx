import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import { ChatProvider } from "@bayes-platform/chat"
import { createFileRoute, Outlet } from "@tanstack/react-router"
import { AppShellSkeleton } from "@/components/shared/AppShellSkeleton"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { loadMe } from "@/features/account"
import {
  AgentCommandCenterProvider,
  EvaluationAccessGate,
  hasEvaluationAccess,
  loadEvaluationWorkspace,
} from "@/features/agents"
import { chat } from "@/features/conversation"
import { loadMyInvitations, NoEvaluationAccessPage } from "@/features/invitations"
import {
  claimAutomaticSignIn,
  hasSession,
  readLoginHint,
  SignInLoopError,
  signIn,
} from "@/lib/auth/session"

/**
 * Every page of the app but the sign-in callback: a session, the signed-in person (`GET eval/me`),
 * something the app holds for them, then the page. A sign-in the API refuses shows here, before any
 * page, and so do the pending invitations of a person the app holds nothing for yet. Every page
 * gets the host of the side panel's tabs, the command center that switches agent, for a person with
 * several, and the app's chat, which the hooks of `@bayes-platform/chat` read.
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
    const [workspace] = await Promise.all([
      loadEvaluationWorkspace(context.queryClient),
      loadMe(context.queryClient),
    ])
    // The page of a person without access lists their invitations.
    if (!hasEvaluationAccess(workspace)) await loadMyInvitations(context.queryClient)
  },
  pendingComponent: AppShellSkeleton,
  errorComponent: RouteErrorState,
  component: AuthenticatedLayout,
})

function AuthenticatedLayout() {
  return (
    <EvaluationAccessGate fallback={<NoEvaluationAccessPage />}>
      {/* ⌘J (Ctrl+J outside Apple systems) opens and closes the side panel. */}
      <SidePanelHostProvider>
        <AgentCommandCenterProvider>
          <ChatProvider chat={chat}>
            <Outlet />
          </ChatProvider>
        </AgentCommandCenterProvider>
      </SidePanelHostProvider>
    </EvaluationAccessGate>
  )
}
