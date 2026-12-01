import { ConversationView } from "@bayes-platform/chat"
import type { ConversationParamsDto } from "@bayes-platform/studio-contracts"
import { useQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { versionStatusOf } from "@/lib/version-status"
import { messageRevisionsQueryOptions } from "../api/queries"
import { useConversationForms } from "../hooks/use-conversation-forms"
import { usePlaygroundVersion } from "../hooks/use-playground-version"
import { ComposerGlow } from "./ComposerGlow"
import { PlaygroundVersionSelect } from "./PlaygroundVersionSelect"
import { ReplyVersion } from "./ReplyVersion"
import { SubAgentReply } from "./SubAgentReply"

export type ConversationPageProps = {
  conversation: ConversationParamsDto
  agentName: string
  /** Whether the project shows the sources of a reply (its `sources-tool` feature). */
  hasSourcesTool: boolean
  /** Shows the history of the agent's versions, on a revision when one is given. */
  onShowVersion?: (revision?: number) => void
  /** The name of an agent of the project, by its id, for the replies a sub-agent wrote itself. */
  agentNameOf?: (agentId: string) => string | undefined
  /** What the page's owner shows at the end of the bar above the conversation. */
  headerEnd?: ReactNode
  /** The owner's panel beside the conversation, such as the agent's settings. */
  sidePanel?: ReactNode
  /** Called when the chat opens one of its own panels: the owner then closes its own. */
  onSidePanelDismiss?: () => void
}

/**
 * A playground conversation: the chat, with the version of the agent's settings its next replies
 * run with in the bar of the message box, and under each reply the version that wrote it. What
 * else the Studio adds to a conversation (the trace of a reply, a test case to save) goes in the
 * other slots of `ConversationView`.
 */
export function ConversationPage({
  conversation,
  agentName,
  hasSourcesTool,
  onShowVersion,
  agentNameOf,
  headerEnd,
  sidePanel,
  onSidePanelDismiss,
}: ConversationPageProps) {
  const forms = useConversationForms(conversation)
  const { versions } = usePlaygroundVersion(conversation)
  // useQuery: optional data, shown under each reply once known, which must not hold the
  // conversation back.
  const { data: revisions } = useQuery(messageRevisionsQueryOptions(conversation))
  return (
    <ConversationView
      conversation={conversation}
      agentName={agentName}
      forms={forms}
      headerEnd={headerEnd}
      sidePanel={sidePanel}
      onSidePanelDismiss={onSidePanelDismiss}
      composerToolbar={
        <PlaygroundVersionSelect
          agent={conversation}
          onShowHistory={onShowVersion ? () => onShowVersion() : undefined}
        />
      }
      composerDecoration={({ isBusy }) => <ComposerGlow isBusy={isBusy} />}
      renderReplyExtras={(message) => {
        const written = revisions?.get(message.id)
        if (written === undefined) return null
        // A sub-agent that holds the conversation writes its replies itself: its name says so,
        // since its revision is none of this agent's versions.
        if (written.agentId !== undefined && written.agentId !== conversation.agentId) {
          return <SubAgentReply agentName={agentNameOf?.(written.agentId) ?? null} />
        }
        const revision = written.revision
        const version = versions.find((candidate) => candidate.revision === revision)
        return (
          <ReplyVersion
            revision={revision}
            status={versionStatusOf(version)}
            version={version}
            onShow={version && onShowVersion ? () => onShowVersion(revision) : null}
          />
        )
      }}
      hasSourcesTool={hasSourcesTool}
    />
  )
}
