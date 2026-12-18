import type { AgentParamsDto, SpeechAvailabilityOutputDto } from "@bayes-platform/chat-contracts"
import { useQuery } from "@tanstack/react-query"
import { useChat } from "../chat-context"

const NOTHING_AVAILABLE: SpeechAvailabilityOutputDto = { dictation: false, readAloud: false }

/**
 * What the platform offers of the voice, for the agent. Until the answer arrives, and when it
 * fails, nothing is: a button that answers 503 is worse than no button.
 */
export function useSpeechAvailability(agent: AgentParamsDto): SpeechAvailabilityOutputDto {
  const chat = useChat()
  // useQuery: optional data, the box and the replies show without it and no loader starts it.
  const { data } = useQuery(chat.speechAvailabilityQueryOptions(agent))
  return data ?? NOTHING_AVAILABLE
}
