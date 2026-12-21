import { type OutgoingMessage, useChat } from "@bayes-platform/chat"
import type { AgentParamsDto, CreateConversationBodyDto } from "@bayes-platform/desk-contracts"
import { DeskConversationsRoutes } from "@bayes-platform/desk-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { invalidateAgentHistory } from "@/features/history"
import { apiRequest } from "@/lib/api-client"

/** The first message of a conversation, and the tag it narrows its search to, when it picks one. */
type StartedConversation = { outgoing: OutgoingMessage } & CreateConversationBodyDto

/**
 * Starts a conversation with its first message, as in the Claude app: creates it, opens it, then
 * streams the replies there.
 */
export function useStartConversation(agent: AgentParamsDto) {
  const chat = useChat()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: async ({ outgoing, documentTagFilter }: StartedConversation) => {
      const created = await apiRequest(DeskConversationsRoutes.createOne, {
        params: agent,
        body: { documentTagFilter },
      })
      invalidateAgentHistory(queryClient, agent.agentId)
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
