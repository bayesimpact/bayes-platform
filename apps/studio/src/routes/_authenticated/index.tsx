import { createFileRoute, redirect } from "@tanstack/react-router"
import { AppLogo } from "@/components/shared/AppLogo"
import { AppShell } from "@/components/shared/AppShell"
import { AppShellSkeleton } from "@/components/shared/AppShellSkeleton"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import {
  agentPathParams,
  chooseDefaultAgent,
  flattenStudioAgents,
  loadStudioWorkspace,
  NoAgentState,
  readLastAgentId,
} from "@/features/agents"
import { AppSidebarFooter } from "@/routes/-components/AppSidebarFooter"

/**
 * The app's home has no page of its own while the person has an agent: it opens the one they
 * used last, else the first one. With several, the command center opens over it, so they can go
 * elsewhere at once. With no agent, the person reads that there is nothing yet.
 */
export const Route = createFileRoute("/_authenticated/")({
  loader: async ({ context }) => {
    const { groups } = await loadStudioWorkspace(context.queryClient)
    const agents = flattenStudioAgents(groups)
    const agent = chooseDefaultAgent(agents, readLastAgentId())
    if (agent) {
      throw redirect({
        to: "/o/$organizationId/p/$projectId/a/$agentId",
        params: agentPathParams(agent),
        search: agents.length > 1 ? { switchAgent: true } : {},
        replace: true,
      })
    }
  },
  pendingComponent: AppShellSkeleton,
  errorComponent: RouteErrorState,
  component: NoAgentRoute,
})

function NoAgentRoute() {
  return (
    <AppShell header={<AppLogo />} footer={<AppSidebarFooter />}>
      <NoAgentState />
    </AppShell>
  )
}
