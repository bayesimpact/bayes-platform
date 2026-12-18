import { HeaderActions } from "@bayes-platform/app-ui/compositions/HeaderActions"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { useVersionHistory } from "@/features/agent-versions"
import { AgentMoreActions, hasPromptVariables, useCurrentAgent } from "@/features/agents"
import {
  forgetChosenRevision,
  invalidateSpeechAvailability,
  NewConversation,
} from "@/features/conversation"
import { AgentSettings } from "@/routes/-components/AgentSettings"

/**
 * The first page of an agent, with the agent's settings in a panel beside it: the playground of
 * a conversation agent, a new conversation which its first message starts. An extraction agent
 * opens a new extraction.
 */
export const Route = createFileRoute("/_authenticated/o/$organizationId/p/$projectId/a/$agentId/")({
  beforeLoad: ({ context, params, search }) => {
    if (context.agent.type === "extraction") {
      throw redirect({
        to: "/o/$organizationId/p/$projectId/a/$agentId/extraction",
        params,
        // What the URL asked of the agent's page goes with it, such as its settings open.
        search,
        replace: true,
      })
    }
  },
  // A new conversation starts on the agent's latest version, the draft when there is one: the
  // version chosen in the conversation the person comes from does not follow them here, nor its
  // voice.
  onEnter: ({ params, context }) => {
    if (forgetChosenRevision(params.agentId))
      void invalidateSpeechAvailability(context.queryClient, params)
  },
  component: AgentRoute,
})

function AgentRoute() {
  const { agent: foundAgent, historyAgent } = Route.useRouteContext()
  const agent = useCurrentAgent(foundAgent)
  const versionHistory = useVersionHistory()
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* In the top bar, at its end, as on an open conversation. */}
        <HeaderActions>
          <AgentMoreActions agent={agent} />
        </HeaderActions>
        <NewConversation
          agent={historyAgent}
          agentName={agent.name}
          greetingMessage={agent.greetingMessage}
          hasPromptVariables={hasPromptVariables(agent)}
          onShowVersions={() => versionHistory.show()}
        />
      </div>
      <AgentSettings agent={agent} agentParams={historyAgent} />
    </div>
  )
}
