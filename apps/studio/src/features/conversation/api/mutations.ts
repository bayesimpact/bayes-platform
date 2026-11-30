import { type OutgoingMessage, useChat } from "@bayes-platform/chat"
import type { AgentParamsDto, CreateConversationInputDto } from "@bayes-platform/studio-contracts"
import { StudioConversationsRoutes } from "@bayes-platform/studio-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { invalidateAgentHistory } from "@/features/history"
import { apiRequest } from "@/lib/api-client"

/** The first message of a playground conversation, and what the conversation starts with. */
export type StartedConversation = CreateConversationInputDto & { outgoing: OutgoingMessage }

/**
 * Starts a playground conversation with its first message, as the Desk starts its own: creates
 * it, on the settings revision and with the variables given, opens it, then streams the replies
 * there.
 */
export function useStartConversation(agent: AgentParamsDto) {
  const chat = useChat()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: async ({ outgoing, agentSettingsRevision, variables }: StartedConversation) => {
      const created = await apiRequest(StudioConversationsRoutes.createOne, {
        params: agent,
        body: { agentSettingsRevision, variables },
      })
      void invalidateAgentHistory(queryClient, agent.agentId)
      const conversation = { ...agent, agentSessionId: created.id }
      // The conversation's loader reads its messages, the agent's greeting among them, first.
      await navigate({
        to: "/o/$organizationId/p/$projectId/a/$agentId/as/$agentSessionId",
        params: conversation,
      })
      await chat.streamReply(queryClient, conversation, outgoing)
    },
  })
}
