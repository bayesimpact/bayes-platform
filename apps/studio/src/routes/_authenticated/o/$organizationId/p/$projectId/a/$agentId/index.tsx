import { HeaderActions } from "@bayes-platform/app-ui/compositions/HeaderActions"
import { createFileRoute } from "@tanstack/react-router"
import { AgentSettingsButton } from "@/features/agent-settings"
import { useVersionHistory } from "@/features/agent-versions"
import { AgentMoreActions, hasPromptVariables } from "@/features/agents"
import { forgetChosenRevision, NewConversation } from "@/features/conversation"
import { AgentHomePage } from "@/routes/-components/AgentHomePage"
import { AgentSettings } from "@/routes/-components/AgentSettings"

/**
 * The first page of an agent, with the agent's settings in a panel beside it. A conversation
 * agent opens on its playground: a new conversation, which its first message starts. An
 * extraction agent, whose playground is not built here yet, opens on a greeting.
 */
export const Route = createFileRoute("/_authenticated/o/$organizationId/p/$projectId/a/$agentId/")({
  // A new conversation starts on the agent's latest version, the draft when there is one: the
  // version chosen in the conversation the person comes from does not follow them here.
  onEnter: ({ params }) => forgetChosenRevision(params.agentId),
  component: AgentRoute,
})

function AgentRoute() {
  const { agent, historyAgent } = Route.useRouteContext()
  const versionHistory = useVersionHistory()
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* In the top bar, at its end, as on an open conversation. */}
        <HeaderActions>
          <AgentSettingsButton />
          <AgentMoreActions agent={agent} />
        </HeaderActions>
        {agent.type === "conversation" ? (
          <NewConversation
            agent={historyAgent}
            agentName={agent.name}
            greetingMessage={agent.greetingMessage}
            hasPromptVariables={hasPromptVariables(agent)}
            onShowVersions={() => versionHistory.show()}
          />
        ) : (
          <AgentHomePage agent={agent} />
        )}
      </div>
      <AgentSettings agent={agent} agentParams={historyAgent} />
    </div>
  )
}
