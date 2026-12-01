import type {
  ConversationFormOutputDto,
  ConversationParamsDto,
} from "@bayes-platform/studio-contracts"
import { useQuery } from "@tanstack/react-query"
import { conversationsQueryOptions, subSessionsQueryOptions } from "@/features/history"
import { withSubSessionForms } from "../conversation-forms"

/**
 * The forms the agents fill in during a conversation: those of the agent's playground
 * conversations, which the history holds, and those its relay sub-agents fill in, each in a
 * sub-session of the conversation.
 */
export function useConversationForms(
  conversation: ConversationParamsDto,
): ConversationFormOutputDto[] {
  // useQuery: optional data, shown once known, which must not hold the conversation back.
  const { data: forms } = useQuery({
    ...conversationsQueryOptions(conversation),
    select: (conversations) =>
      conversations.find((session) => session.id === conversation.agentSessionId)?.forms ?? [],
  })
  // useQuery: optional data too. A conversation without a relay sub-agent has no sub-session.
  const { data: subSessions } = useQuery(subSessionsQueryOptions(conversation))
  return withSubSessionForms(forms ?? [], subSessions ?? [])
}
