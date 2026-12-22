import { useMediaQuery } from "@bayes-platform/frontend-lib"
import { createFileRoute, notFound, Outlet, useMatches, useParams } from "@tanstack/react-router"
import { AgentName } from "@/components/shared/AgentName"
import { AppShell } from "@/components/shared/AppShell"
import { AppShellSkeleton } from "@/components/shared/AppShellSkeleton"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { SidebarClosedOnly } from "@/components/shared/SidebarClosedOnly"
import {
  AgentNameSheet,
  AgentSettingsPanelProvider,
  CategoriesSheet,
  DeprecatedModelBanner,
  EmbedSheet,
} from "@/features/agent-settings"
import { VersionHistoryProvider } from "@/features/agent-versions"
import {
  AgentSidebarHeader,
  agentPathParams,
  agentSearchSchema,
  canUpdateAgent,
  findAgent,
  hasAgentEmbed,
  keepSettingsTab,
  loadStudioWorkspace,
  rememberLastAgent,
  useCurrentAgent,
} from "@/features/agents"
import {
  AgentHistorySection,
  NewSessionLink,
  prefetchAgentHistory,
  SessionTitle,
} from "@/features/history"
import { uuidParams } from "@/lib/not-found"
import { AgentPagesNav } from "@/routes/-components/AgentPagesNav"
import { AppSidebarFooter } from "@/routes/-components/AppSidebarFooter"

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
  loader: ({ context, location }) => {
    rememberLastAgent(context.agent.id)
    if (!location.pathname.endsWith("/edit"))
      prefetchAgentHistory(context.queryClient, context.historyAgent)
  },
  pendingComponent: AppShellSkeleton,
  errorComponent: RouteErrorState,
  component: AgentLayout,
})

/** The routes of an agent that are its playground, which scroll inside their own page. */
const PLAYGROUND_ROUTE_IDS: readonly string[] = [
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/",
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/as/$agentSessionId",
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/extraction/",
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/extraction/runs/$extractionRunId",
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/extraction/csv/$documentId",
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/extraction/csv-runs/$csvRunId",
]

function AgentLayout() {
  const { agent: foundAgent, historyAgent } = Route.useRouteContext()
  const agent = useCurrentAgent(foundAgent)
  const { settings: isSettingsAsked } = Route.useSearch()
  // Tailwind's `xl`, from which the playground keeps room beside the settings: the
  // settings open by themselves there, until the person closes or opens them.
  const isWideEnoughForSettings = useMediaQuery("(min-width: 80rem)")
  // The agent's first page and its sessions are its playground.
  // The open conversation, whose name the bar shows in place of the agent's.
  const agentSessionId = useParams({ strict: false, select: (params) => params.agentSessionId })
  const isEditor = useMatches({
    select: (matches) =>
      matches.some(
        (match) =>
          match.routeId === "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/edit",
      ),
  })
  const isPlayground = useMatches({
    select: (matches) => matches.some((match) => PLAYGROUND_ROUTE_IDS.includes(match.routeId)),
  })
  return (
    // Around the shell, so its sidebar opens the history of the versions too. The settings
    // panel stays as the person left it from one page of the agent to the next, and from one
    // visit to the next.
    <AgentSettingsPanelProvider
      key={agent.id}
      isAsked={isSettingsAsked}
      isRoomy={isWideEnoughForSettings}
      // The playground's pages show the settings panel; a page about the agent does not.
      hasPanel={isPlayground}
      isEditor={isEditor}
    >
      {/* The history of the versions opens over any page of the agent. */}
      <VersionHistoryProvider
        agent={historyAgent}
        agentName={agent.name}
        canManage={canUpdateAgent(agent)}
      >
        {isEditor ? (
          <Outlet />
        ) : (
          <AppShell
            header={<AgentSidebarHeader currentAgent={agent} />}
            sidebar={
              <>
                <NewSessionLink agent={historyAgent} />
                <AgentHistorySection agent={historyAgent} />
              </>
            }
            // The group about the agent stays at the bottom of the sidebar, above the person's
            // menu, while the history scrolls above it.
            footer={
              <>
                <AgentPagesNav agent={agent} />
                <AppSidebarFooter />
              </>
            }
            // The sidebar names the agent and its conversations; the bar above the page takes over
            // while it is closed: the conversation open, else the agent.
            title={
              <SidebarClosedOnly>
                {agentSessionId ? (
                  <SessionTitle agent={historyAgent} agentSessionId={agentSessionId} />
                ) : (
                  <AgentName name={agent.name} type={agent.type} />
                )}
              </SidebarClosedOnly>
            }
          >
            {/* The playground scrolls inside its conversation; a page about the agent, such as its
              feedback, scrolls whole. */}
            {isPlayground ? (
              <div className="flex min-h-0 flex-1 flex-col">
                {/* Above the playground: it cannot be dismissed. */}
                <div className="px-6 pt-4 empty:hidden">
                  <DeprecatedModelBanner agent={historyAgent} />
                </div>
                <Outlet />
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                <div className="px-4 pt-4 empty:hidden md:px-8">
                  <DeprecatedModelBanner agent={historyAgent} />
                </div>
                <Outlet />
              </div>
            )}
          </AppShell>
        )}
        {/* The agent's name opens over any page of the agent, from the sidebar. */}
        {canUpdateAgent(agent) ? (
          <AgentNameSheet agent={agentPathParams(agent)} agentName={agent.name} />
        ) : null}
        {/* So does how the agent is embedded. */}
        {hasAgentEmbed(agent) ? (
          <EmbedSheet
            agent={agentPathParams(agent)}
            agentName={agent.name}
            isDisabled={!canUpdateAgent(agent)}
          />
        ) : null}
        {/* So do the categories a conversation agent sorts its conversations in. */}
        {agent.type === "conversation" ? (
          <CategoriesSheet
            agent={agentPathParams(agent)}
            agentName={agent.name}
            isDisabled={!canUpdateAgent(agent)}
          />
        ) : null}
      </VersionHistoryProvider>
    </AgentSettingsPanelProvider>
  )
}
