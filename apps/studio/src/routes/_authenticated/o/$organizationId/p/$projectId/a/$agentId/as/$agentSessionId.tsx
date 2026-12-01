import { ConversationSkeleton } from "@bayes-platform/chat"
import { TRACE_READ_PERMISSION } from "@bayes-platform/studio-contracts"
import { createFileRoute } from "@tanstack/react-router"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { useMe } from "@/features/account"
import { AgentSettingsButton, useAgentSettingsPanel } from "@/features/agent-settings"
import { useVersionHistory } from "@/features/agent-versions"
import {
  AgentMoreActions,
  flattenStudioAgents,
  hasSourcesTool,
  useStudioWorkspace,
} from "@/features/agents"
import { ConversationPage, chat, loadConversation } from "@/features/conversation"
import { loadExtractionEntry, SessionHeaderActions, SessionPage } from "@/features/history"
import { uuidParams } from "@/lib/not-found"
import { AgentSettings } from "@/routes/-components/AgentSettings"

/**
 * A playground session of the person with the agent, which the sidebar's history opens: the
 * conversation with a conversation agent, and for now the name of an extraction.
 */
export const Route = createFileRoute(
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/as/$agentSessionId",
)({
  params: { parse: uuidParams("agentSessionId") },
  loader: async ({ context, params }) => {
    if (context.agent.type === "conversation") {
      await loadConversation(context.queryClient, params)
      return { extraction: null }
    }
    return {
      extraction: await loadExtractionEntry(context.queryClient, params, params.agentSessionId),
    }
  },
  // Leaving the conversation stops reading its reply; the server finishes writing it.
  onLeave: ({ params }) => chat.stopReplyStream(params.agentSessionId),
  pendingComponent: ConversationSkeleton,
  errorComponent: RouteErrorState,
  component: SessionRoute,
})

function SessionRoute() {
  const { agent, historyAgent } = Route.useRouteContext()
  const params = Route.useParams()
  const { extraction } = Route.useLoaderData()
  const settingsPanel = useAgentSettingsPanel()
  const versionHistory = useVersionHistory()
  const me = useMe()
  const { groups } = useStudioWorkspace()
  // The agents of the project, which name a sub-agent where the conversation shows one.
  const agentNameOf = (agentId: string) =>
    flattenStudioAgents(groups).find(
      (candidate) => candidate.id === agentId && candidate.project.id === agent.project.id,
    )?.name
  if (extraction) return <SessionPage entry={extraction} />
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
          <AgentSettingsButton />
          <AgentMoreActions agent={agent} />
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
