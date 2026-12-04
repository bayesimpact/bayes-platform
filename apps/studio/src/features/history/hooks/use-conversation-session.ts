import type { AgentParamsDto, ConversationSessionOutputDto } from "@bayes-platform/studio-contracts"
import { useQuery } from "@tanstack/react-query"
import { conversationsQueryOptions } from "../api/queries"

/**
 * A playground conversation of the person, as the history lists it: its title, its trace, the
 * sub-agent that holds it. `undefined` until the history is known, or when it does not list it.
 */
export function useConversationSession(
  agent: AgentParamsDto,
  agentSessionId: string,
): ConversationSessionOutputDto | undefined {
  // useQuery: optional data, shown once known, which must not hold the conversation back.
  const { data } = useQuery({
    ...conversationsQueryOptions(agent),
    select: (conversations) => conversations.find((session) => session.id === agentSessionId),
  })
  return data
}
