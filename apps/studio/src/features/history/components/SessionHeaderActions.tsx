import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import { ExternalLink } from "@bayes-platform/app-ui/compositions/ExternalLink"
import { Trans, useLingui } from "@lingui/react/macro"
import { useNavigate } from "@tanstack/react-router"
import { BotIcon, Trash2Icon } from "lucide-react"
import { useEffect, useState } from "react"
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
 * conversation, the link to its trace for who may read traces, and its deletion.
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
  const [isTraceShown, setIsTraceShown] = useState(false)
  const traceUrl = canViewTraces ? session?.traceUrl : undefined
  const hasTrace = traceUrl !== undefined

  // The Control key shows and hides the link to the trace: a key of the window, which an effect
  // subscribes to.
  useEffect(() => {
    if (!hasTrace) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Control") setIsTraceShown((wasShown) => !wasShown)
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [hasTrace])

  const activeAgentName = session?.activeAgentId
    ? (agentNameOf(session.activeAgentId) ?? t`Missing agent`)
    : null
  const title = session?.title ?? t`New conversation`

  return (
    <>
      {activeAgentName ? (
        <Badge variant="secondary">
          <BotIcon aria-hidden />
          <Trans>Talking to {activeAgentName}</Trans>
        </Badge>
      ) : null}
      {traceUrl && isTraceShown ? (
        <ExternalLink href={traceUrl} className="inline-flex items-center gap-1 text-sm">
          <Trans comment="The link to the technical trace of a session">Trace</Trans>
        </ExternalLink>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={t`Delete this conversation`}
        onClick={() => setIsConfirmingDelete(true)}
      >
        <Trash2Icon aria-hidden />
      </Button>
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
