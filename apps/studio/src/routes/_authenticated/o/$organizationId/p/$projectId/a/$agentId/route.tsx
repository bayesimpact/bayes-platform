import { createFileRoute, notFound, Outlet, useMatches } from "@tanstack/react-router"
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
  keepSettingsTab,
  loadStudioWorkspace,
  rememberLastAgent,
} from "@/features/agents"
import { PlaygroundBackdrop } from "@/features/conversation"
import { AgentHistorySection, NewSessionLink, prefetchAgentHistory } from "@/features/history"
import { uuidParams } from "@/lib/not-found"
import { AgentPagesNav } from "@/routes/-components/AgentPagesNav"
import { AppSidebarFooter } from "@/routes/-components/AppSidebarFooter"
import { PlaygroundProductionBand } from "@/routes/-components/PlaygroundProductionBand"

/**
 * The frame of every page of an agent: the sidebar with the agent switcher, the person's
 * playground sessions with the agent and the person's menu, the page in the center. An agent the
 * app does not hold for the person is not found.
 */
export const Route = createFileRoute("/_authenticated/o/$organizationId/p/$projectId/a/$agentId")({
  params: { parse: uuidParams("organizationId", "projectId", "agentId") },
  validateSearch: agentSearchSchema,
  // The tab of the settings stays in the URL from one page of the agent to the next.
  search: { middlewares: [keepSettingsTab] },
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

/** The routes of an agent that are its playground, which the page frames as such. */
const PLAYGROUND_ROUTE_IDS: readonly string[] = [
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/",
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/as/$agentSessionId",
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/extraction/",
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/extraction/runs/$extractionRunId",
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/extraction/csv/$documentId",
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/extraction/csv-runs/$csvRunId",
]

function AgentLayout() {
  const { agent, historyAgent } = Route.useRouteContext()
  const { settings: isSettingsAsked } = Route.useSearch()
  // The agent's first page and its sessions are its playground.
  const isPlayground = useMatches({
    select: (matches) => matches.some((match) => PLAYGROUND_ROUTE_IDS.includes(match.routeId)),
  })
  return (
    <AppShell
      header={<AgentSidebarHeader currentAgent={agent} />}
      sidebar={
        <>
          <NewSessionLink agent={historyAgent} />
          <AgentPagesNav agent={agent} />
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
          {/* The playground wears its frame; a page about the agent, such as its feedback, does not. */}
          {isPlayground ? (
            <PlaygroundBackdrop agent={historyAgent}>
              {/*
                Above the playground, under its tag: the warning, which cannot be dismissed, then
                the band about the version in production, on one line.
              */}
              <div className="flex flex-col gap-2 px-6 pt-10">
                <DeprecatedModelBanner agent={historyAgent} />
                <PlaygroundProductionBand agent={agent} />
              </div>
              <Outlet />
            </PlaygroundBackdrop>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <div className="px-4 pt-4 empty:hidden md:px-8">
                <DeprecatedModelBanner agent={historyAgent} />
              </div>
              <Outlet />
            </div>
          )}
        </VersionHistoryProvider>
      </AgentSettingsPanelProvider>
    </AppShell>
  )
}
