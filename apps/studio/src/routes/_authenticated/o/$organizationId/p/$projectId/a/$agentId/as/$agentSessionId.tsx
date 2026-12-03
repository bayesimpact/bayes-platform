import { ConversationSkeleton } from "@bayes-platform/chat"
import { TRACE_READ_PERMISSION } from "@bayes-platform/studio-contracts"
import { createFileRoute } from "@tanstack/react-router"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { useMe } from "@/features/account"
import { useAgentSettingsPanel } from "@/features/agent-settings"
import { useVersionHistory } from "@/features/agent-versions"
import {
  flattenStudioAgents,
  hasSourcesTool,
  requireAgentType,
  useCurrentAgent,
  useStudioWorkspace,
} from "@/features/agents"
import { ConversationPage, chat, loadConversation } from "@/features/conversation"
import { SessionHeaderActions } from "@/features/history"
import { uuidParams } from "@/lib/not-found"
import { AgentHeaderActions } from "@/routes/-components/AgentHeaderActions"
import { AgentSettings } from "@/routes/-components/AgentSettings"

/**
 * A playground conversation of the person with a conversation agent, which the sidebar's
 * history opens. An extraction has its own pages: for an extraction agent, this one is not found.
 */
export const Route = createFileRoute(
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/as/$agentSessionId",
)({
  params: { parse: uuidParams("agentSessionId") },
  beforeLoad: ({ context }) => requireAgentType(context.agent, "conversation"),
  loader: ({ context, params }) => loadConversation(context.queryClient, params),
  // Leaving the conversation stops reading its reply; the server finishes writing it.
  onLeave: ({ params }) => chat.stopReplyStream(params.agentSessionId),
  pendingComponent: ConversationSkeleton,
  errorComponent: RouteErrorState,
  component: SessionRoute,
})

function SessionRoute() {
  const { agent: foundAgent, historyAgent } = Route.useRouteContext()
  const agent = useCurrentAgent(foundAgent)
  const params = Route.useParams()
  const settingsPanel = useAgentSettingsPanel()
  const versionHistory = useVersionHistory()
  const me = useMe()
  const { groups } = useStudioWorkspace()
  // The agents of the project, which name a sub-agent where the conversation shows one.
  const agentNameOf = (agentId: string) =>
    flattenStudioAgents(groups).find(
      (candidate) => candidate.id === agentId && candidate.project.id === agent.project.id,
    )?.name
  return (
    <ConversationPage
      key={params.agentSessionId}
      conversation={params}
      agentName={agent.name}
      hasSourcesTool={hasSourcesTool(agent)}
      onShowVersion={versionHistory.show}
      agentNameOf={agentNameOf}
      projectPermissions={agent.project.permissions}
      headerEnd={
        <>
          <SessionHeaderActions
            agent={historyAgent}
            agentSessionId={params.agentSessionId}
            canViewTraces={me.user.globalPermissions.includes(TRACE_READ_PERMISSION)}
            agentNameOf={agentNameOf}
          />
          <AgentHeaderActions agent={agent} />
        </>
      }
      // One panel shows beside a conversation at a time: the chat's own closes the settings.
      onSidePanelDismiss={settingsPanel.close}
      sidePanel={
        settingsPanel.isOpen ? <AgentSettings agent={agent} agentParams={historyAgent} /> : null
      }
    />
  )
}
