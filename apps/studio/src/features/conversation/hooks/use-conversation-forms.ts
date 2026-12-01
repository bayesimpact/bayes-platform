import type {
  ConversationFormOutputDto,
  ConversationParamsDto,
} from "@bayes-platform/studio-contracts"
import { useQuery } from "@tanstack/react-query"
import { conversationsQueryOptions, subSessionsQueryOptions } from "@/features/history"
import { type OwnForm, withOwnForm, withSubSessionForms } from "../conversation-forms"

/**
 * The forms the agents fill in during a conversation: the agent's own, on the schema of the
 * version the playground runs, with what the history holds of it; those of the sub-agents the
 * conversation was handed to, which the history holds too; and those its relay sub-agents fill
 * in, each in a sub-session of the conversation.
 */
export function useConversationForms(
  conversation: ConversationParamsDto,
  ownForm: Pick<OwnForm, "agentName" | "schema">,
): ConversationFormOutputDto[] {
  // useQuery: optional data, shown once known, which must not hold the conversation back.
  const { data: forms } = useQuery({
    ...conversationsQueryOptions(conversation),
    select: (conversations) =>
      conversations.find((session) => session.id === conversation.agentSessionId)?.forms ?? [],
  })
  // useQuery: optional data too. A conversation without a relay sub-agent has no sub-session.
  const { data: subSessions } = useQuery(subSessionsQueryOptions(conversation))
  return withSubSessionForms(
    withOwnForm(forms ?? [], { agentId: conversation.agentId, ...ownForm }),
    subSessions ?? [],
  )
}
