import type {
  ConversationFormOutputDto,
  ConversationParamsDto,
} from "@bayes-platform/studio-contracts"
import { useQuery } from "@tanstack/react-query"
import { conversationsQueryOptions } from "@/features/history"

/**
 * The forms the agents fill in during a conversation, from the agent's playground conversations,
 * which the history holds.
 */
export function useConversationForms(
  conversation: ConversationParamsDto,
): ConversationFormOutputDto[] {
  // useQuery: optional data, shown once known, which must not hold the conversation back.
  const { data } = useQuery({
    ...conversationsQueryOptions(conversation),
    select: (conversations) =>
      conversations.find((session) => session.id === conversation.agentSessionId)?.forms ?? [],
  })
  return data ?? []
}
