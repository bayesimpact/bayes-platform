import { ConversationView } from "@bayes-platform/chat"
import type { ConversationParamsDto } from "@bayes-platform/studio-contracts"
import { useQuery } from "@tanstack/react-query"
import { type ReactNode, useState } from "react"
import { MemoryButton, MemoryPanel, MemoryProposals, savedMemoryIdsOf } from "@/features/memory"
import { SaveAsTestCase } from "@/features/test-cases"
import { versionStatusOf } from "@/lib/version-status"
import { messageRevisionsQueryOptions } from "../api/queries"
import { ownFormSchemaOf } from "../conversation-forms"
import { useConversationForms } from "../hooks/use-conversation-forms"
import { usePlaygroundVersion } from "../hooks/use-playground-version"
import { ComposerGlow } from "./ComposerGlow"
import { PlaygroundTag } from "./PlaygroundTag"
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
  /** What the person may do on the agent's project: it opens what a reply can be saved as. */
  projectPermissions?: string[]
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
  projectPermissions = [],
  agentNameOf,
  headerEnd,
  sidePanel,
  onSidePanelDismiss,
}: ConversationPageProps) {
  const { versions, version: runningVersion } = usePlaygroundVersion(conversation)
  // The agent's own form reads its fields from the version the playground runs, so a draft
  // that changed the form shows the fields its replies fill in.
  const forms = useConversationForms(conversation, {
    agentName,
    schema: ownFormSchemaOf(runningVersion),
  })
  const [isMemoryOpen, setIsMemoryOpen] = useState(false)
  // One panel shows beside a conversation at a time: the owner's, such as the settings, takes
  // the place of the memory, which then stays closed.
  if (sidePanel && isMemoryOpen) setIsMemoryOpen(false)
  // useQuery: optional data, shown under each reply once known, which must not hold the
  // conversation back.
  const { data: revisions } = useQuery(messageRevisionsQueryOptions(conversation))
  return (
    <ConversationView
      conversation={conversation}
      agentName={agentName}
      forms={forms}
      headerStart={
        <MemoryButton
          agent={conversation}
          isOpen={isMemoryOpen}
          onToggle={() => {
            // The memory takes the place of the owner's panel.
            if (!isMemoryOpen) onSidePanelDismiss?.()
            setIsMemoryOpen(!isMemoryOpen)
          }}
        />
      }
      headerEnd={headerEnd}
      sidePanel={
        isMemoryOpen ? (
          <MemoryPanel agent={conversation} onClose={() => setIsMemoryOpen(false)} />
        ) : (
          sidePanel
        )
      }
      onSidePanelDismiss={() => {
        setIsMemoryOpen(false)
        onSidePanelDismiss?.()
      }}
      composerToolbar={
        <PlaygroundVersionSelect
          agent={conversation}
          onShowHistory={onShowVersion ? () => onShowVersion() : undefined}
        />
      }
      composerDecoration={({ isBusy }) => (
        <>
          <PlaygroundTag placement="box" />
          <ComposerGlow isBusy={isBusy} />
        </>
      )}
      // The facts the reply saved or proposes to remember, which the person answers in the reply.
      renderReplyExtras={(message) => {
        const memoryIds = savedMemoryIdsOf(message.toolResults)
        return memoryIds.length > 0 ? (
          <MemoryProposals agent={conversation} memoryIds={memoryIds} />
        ) : null
      }}
      // With the chat's own actions under the reply, before the copy button, and out of the way
      // as they are until the pointer is over the reply: who wrote it, and its test case.
      renderReplyActions={(message) => {
        const written = revisions?.get(message.id)
        const version = versions.find((candidate) => candidate.revision === written?.revision)
        // A reply that ended as it should can become a test case of the project.
        const canBeTestCase = message.status === "completed" && message.failure === null
        if (written === undefined && !canBeTestCase) return null
        return (
          <span className="mr-1 flex items-center gap-1">
            {written === undefined ? null : written.agentId !== undefined &&
              written.agentId !== conversation.agentId ? (
              // A sub-agent that holds the conversation writes its replies itself: its name says
              // so, since its revision is none of this agent's versions.
              <SubAgentReply agentName={agentNameOf?.(written.agentId) ?? null} />
            ) : (
              <ReplyVersion
                revision={written.revision}
                status={versionStatusOf(version)}
                version={version}
                onShow={version && onShowVersion ? () => onShowVersion(written.revision) : null}
              />
            )}
            {canBeTestCase ? (
              <SaveAsTestCase
                project={conversation}
                projectPermissions={projectPermissions}
                source={{ agentMessageId: message.id, answer: message.content, feedback: null }}
              />
            ) : null}
          </span>
        )
      }}
      hasSourcesTool={hasSourcesTool}
    />
  )
}
