import { createFileRoute, notFound, Outlet } from "@tanstack/react-router"
import { AgentName } from "@/components/shared/AgentName"
import { AppShell } from "@/components/shared/AppShell"
import { AppShellSkeleton } from "@/components/shared/AppShellSkeleton"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { SidebarClosedOnly } from "@/components/shared/SidebarClosedOnly"
import { AgentSettingsPanelProvider, DeprecatedModelBanner } from "@/features/agent-settings"
import { VersionHistoryProvider } from "@/features/agent-versions"
import {
  AgentSidebarHeader,
  agentPathParams,
  agentSearchSchema,
  canUpdateAgent,
  findAgent,
  loadStudioWorkspace,
  rememberLastAgent,
} from "@/features/agents"
import { PlaygroundBackdrop } from "@/features/conversation"
import { AgentHistorySection, NewSessionLink, prefetchAgentHistory } from "@/features/history"
import { uuidParams } from "@/lib/not-found"
import { AppSidebarFooter } from "@/routes/-components/AppSidebarFooter"

/**
 * The frame of every page of an agent: the sidebar with the agent switcher, the person's
 * playground sessions with the agent and the person's menu, the page in the center. An agent the
 * app does not hold for the person is not found.
 */
export const Route = createFileRoute("/_authenticated/o/$organizationId/p/$projectId/a/$agentId")({
  params: { parse: uuidParams("organizationId", "projectId", "agentId") },
  validateSearch: agentSearchSchema,
  beforeLoad: async ({ context, params }) => {
    const { groups } = await loadStudioWorkspace(context.queryClient)
    const agent = findAgent(groups, params)
    if (!agent) throw notFound()
    return { agent, historyAgent: { ...agentPathParams(agent), type: agent.type } }
  },
  // The history must not block the page: its query starts here, unawaited.
  loader: ({ context }) => {
    rememberLastAgent(context.agent.id)
    prefetchAgentHistory(context.queryClient, context.historyAgent)
  },
  pendingComponent: AppShellSkeleton,
  errorComponent: RouteErrorState,
  component: AgentLayout,
})

function AgentLayout() {
  const { agent, historyAgent } = Route.useRouteContext()
  const { settings: isSettingsAsked } = Route.useSearch()
  return (
    <AppShell
      header={<AgentSidebarHeader currentAgent={agent} />}
      sidebar={
        <>
          <NewSessionLink agent={historyAgent} />
          <AgentHistorySection agent={historyAgent} />
        </>
      }
      footer={<AppSidebarFooter />}
      // The sidebar names the agent; the bar above the page takes over while it is closed.
      title={
        <SidebarClosedOnly>
          <AgentName name={agent.name} type={agent.type} />
        </SidebarClosedOnly>
      }
    >
      {/* The settings panel stays as the person left it from one page of the agent to the next. */}
      <AgentSettingsPanelProvider key={agent.id} isInitiallyOpen={isSettingsAsked === true}>
        {/* The history of the versions opens over any page of the agent. */}
        <VersionHistoryProvider
          agent={historyAgent}
          agentName={agent.name}
          canManage={canUpdateAgent(agent)}
        >
          <PlaygroundBackdrop agent={historyAgent}>
            {/* Above every page of the agent, under the playground's tag: it cannot be dismissed. */}
            <div className="px-6 pt-10 empty:hidden">
              <DeprecatedModelBanner agent={historyAgent} />
            </div>
            <Outlet />
          </PlaygroundBackdrop>
        </VersionHistoryProvider>
      </AgentSettingsPanelProvider>
    </AppShell>
  )
}
