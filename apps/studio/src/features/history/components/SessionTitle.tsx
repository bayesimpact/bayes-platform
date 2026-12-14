import { useLingui } from "@lingui/react/macro"
import type { HistoryAgent } from "../history-entries"
import { useConversationSession } from "../hooks/use-conversation-session"

export type SessionTitleProps = {
  agent: HistoryAgent
  agentSessionId: string
}

/**
 * The name of an open playground conversation, as the history lists it, which the bar above it
 * shows while the sidebar, and its history, are hidden.
 */
export function SessionTitle({ agent, agentSessionId }: SessionTitleProps) {
  const { t } = useLingui()
  const session = useConversationSession(agent, agentSessionId)
  return <>{session?.title ?? t`New conversation`}</>
}
