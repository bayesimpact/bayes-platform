import type { AgentSessionMessageDto } from "@bayes-platform/api-contracts"

/** The public stream accepts the original text again after a failed reply. */
export function failedTurn(messages: AgentSessionMessageDto[]) {
  const reply = [...messages].reverse().find((message) => message.role !== "tool")
  if (reply?.role !== "assistant" || (reply.status !== "error" && reply.status !== "aborted"))
    return null
  const user = [...messages].reverse().find((message) => message.role === "user")
  return user ? { reply, user } : null
}
