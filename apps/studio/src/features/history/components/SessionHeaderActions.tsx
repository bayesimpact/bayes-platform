import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import { Trans, useLingui } from "@lingui/react/macro"
import { useNavigate } from "@tanstack/react-router"
import { BotIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"
import { HeaderTitleEnd } from "@/components/shared/HeaderTitleEnd"
import { TraceLink } from "@/components/shared/TraceLink"
import { useIsSidebarOpen } from "@/hooks/use-is-sidebar-open"
import { agentParamsOf } from "@/lib/agent-params"
import type { HistoryAgent } from "../history-entries"
import { useConversationSession } from "../hooks/use-conversation-session"
import { DeleteEntryDialog } from "./DeleteEntryDialog"

export type SessionHeaderActionsProps = {
  agent: HistoryAgent
  agentSessionId: string
  /** Whether the person may read the traces of the platform's sessions. */
  canViewTraces: boolean
  /** The name of an agent of the project, by its id: `undefined` for one the person cannot read. */
  agentNameOf: (agentId: string) => string | undefined
}

/**
 * What the bar above an open playground conversation says and does about the conversation
 * itself, as the Studio of apps/web does: the sub-agent the person talks to while one holds the
 * conversation, the link to its trace for who may read traces, and its deletion. The deletion
 * shows while the sidebar is closed, beside the agent's name the bar then shows, at its start:
 * the open sidebar deletes the conversation from its entry of the history.
 */
export function SessionHeaderActions({
  agent,
  agentSessionId,
  canViewTraces,
  agentNameOf,
}: SessionHeaderActionsProps) {
  const { t } = useLingui()
  const navigate = useNavigate()
  const session = useConversationSession(agent, agentSessionId)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const activeAgentName = session?.activeAgentId
    ? (agentNameOf(session.activeAgentId) ?? t`Missing agent`)
    : null
  const title = session?.title ?? t`New conversation`
  const isSidebarOpen = useIsSidebarOpen()

  return (
    <>
      {activeAgentName ? (
        <Badge variant="secondary">
          <BotIcon aria-hidden />
          <Trans>Talking to {activeAgentName}</Trans>
        </Badge>
      ) : null}
      <TraceLink traceUrl={canViewTraces ? session?.traceUrl : undefined} />
      {/* The open sidebar deletes the conversation from its entry of the history. */}
      {isSidebarOpen ? null : (
        <HeaderTitleEnd>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t`Delete this conversation`}
            onClick={() => setIsConfirmingDelete(true)}
          >
            <Trash2Icon aria-hidden />
          </Button>
        </HeaderTitleEnd>
      )}
      <DeleteEntryDialog
        agent={agent}
        entry={{ kind: "conversation", id: agentSessionId }}
        title={title}
        isOpen={isConfirmingDelete}
        onOpenChange={setIsConfirmingDelete}
        // The conversation is gone: its agent's first page takes its place.
        onDeleted={() =>
          void navigate({
            to: "/o/$organizationId/p/$projectId/a/$agentId",
            params: agentParamsOf(agent),
            replace: true,
          })
        }
      />
    </>
  )
}
