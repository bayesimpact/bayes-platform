import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { fullDateTimeOf } from "@bayes-platform/frontend-lib"
import { Trans, useLingui } from "@lingui/react/macro"
import { useNavigate } from "@tanstack/react-router"
import { BotIcon, EllipsisIcon, Trash2Icon } from "lucide-react"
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
 * itself, as the Studio of apps/web does: when it last changed, the sub-agent the person talks to
 * while one holds the conversation, the link to its trace for who may read traces, and its
 * deletion. While the sidebar is open, the bar gives the date at its start, and the history
 * deletes the conversation from its entry. Once it is hidden, the bar names the conversation
 * (`SessionTitle`), and a menu just after its name gives the date and the deletion.
 */
export function SessionHeaderActions({
  agent,
  agentSessionId,
  canViewTraces,
  agentNameOf,
}: SessionHeaderActionsProps) {
  const { t, i18n } = useLingui()
  const navigate = useNavigate()
  const session = useConversationSession(agent, agentSessionId)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const activeAgentName = session?.activeAgentId
    ? (agentNameOf(session.activeAgentId) ?? t`Missing agent`)
    : null
  const title = session?.title ?? t`New conversation`
  const isSidebarOpen = useIsSidebarOpen()
  // When the conversation last changed, as the history knows it.
  const lastUpdate = session ? (
    <time
      dateTime={new Date(session.updatedAt).toISOString()}
      className="px-1 text-sm whitespace-nowrap text-muted-foreground"
    >
      {fullDateTimeOf(session.updatedAt, i18n.locale)}
    </time>
  ) : null

  return (
    <>
      {activeAgentName ? (
        <Badge variant="secondary">
          <BotIcon aria-hidden />
          <Trans>Talking to {activeAgentName}</Trans>
        </Badge>
      ) : null}
      <TraceLink traceUrl={canViewTraces ? session?.traceUrl : undefined} />
      <HeaderTitleEnd>
        {isSidebarOpen ? (
          lastUpdate
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t`Conversation actions`}
                />
              }
            >
              <EllipsisIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-56">
              {lastUpdate ? (
                <>
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>{lastUpdate}</DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuItem variant="destructive" onClick={() => setIsConfirmingDelete(true)}>
                <Trash2Icon aria-hidden />
                <Trans>Delete this conversation</Trans>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </HeaderTitleEnd>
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
