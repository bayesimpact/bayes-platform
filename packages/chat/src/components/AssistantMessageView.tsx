import { Message, MessageContent } from "@bayes-platform/app-ui/components/message"
import { CopyButton } from "@bayes-platform/app-ui/compositions/CopyButton"
import { RelativeTime } from "@bayes-platform/app-ui/compositions/RelativeTime"
import type { ConversationParamsDto } from "@bayes-platform/chat-contracts"
import { toolResultText } from "@bayes-platform/mcp-app-host"
import { Trans, useLingui } from "@lingui/react/macro"
import { type ReactNode, useState } from "react"
import { QUOTABLE_ATTRIBUTE } from "../annotation"
import { useReportMcpAppFailure } from "../api/mutations"
import { type ChatMessage, isBeingWritten, isLocalMessageId } from "../chat-messages"
import type { TaskChecks } from "../hooks/use-task-checks"
import {
  type AppsHtml,
  appsWithoutCard,
  hasMeaningfulText,
  type UnavailableApps,
} from "../mcp-apps"
import type { OpenedResource } from "../resource-media"
import { FeedbackDialog } from "./FeedbackDialog"
import { FollowUpQuestions } from "./FollowUpQuestions"
import { GoodReplyButton } from "./GoodReplyButton"
import { Markdown } from "./Markdown"
import { McpAppsList, type McpAppsListProps } from "./McpAppsList"
import { MessageActions } from "./MessageActions"
import { ReplyError } from "./ReplyError"
import { ResourceCards } from "./ResourceCards"
import { SourcesList } from "./SourcesList"
import { ToolSteps } from "./ToolSteps"

export type AssistantMessageViewProps = {
  conversation: ConversationParamsDto
  message: ChatMessage
  now: number
  /** Whether the project shows the sources of a reply (its `sources-tool` feature). */
  hasSourcesTool: boolean
  appsHtml: AppsHtml
  onAppMessage: (text: string) => void
  /** Opens a resource a reply points to beside the conversation. */
  onOpenResource: (resource: OpenedResource) => void
  /** The tasks of the replies, as the person left them, and their ticks. */
  taskChecks: TaskChecks
  /** The questions to show as buttons under the reply: only the last reply has some. */
  followUpQuestions: string[]
  /** Sends a suggested question as the person's next message. */
  onFollowUpQuestion: (question: string) => void
  /** What the app adds to the reply, between its resources and its sources. */
  renderReplyExtras?: (message: ChatMessage) => ReactNode
  /**
   * What the app adds at the start of the reply's actions, before the copy button: `null` for a
   * reply it adds nothing to. A reply with nothing to copy still shows them.
   */
  renderReplyActions?: (message: ChatMessage) => ReactNode
  /** Whether the reply is only read, as a reviewer reads a tester's: no feedback, no tick. */
  isReadOnly?: boolean
}

/**
 * A reply of the agent: its steps, its text, and what came with it (MCP App cards, resources,
 * what the app adds, sources), then its actions. A reply whose app cannot render shows the tool's
 * text instead, when its own says nothing, and tells the API of the failure.
 */
export function AssistantMessageView({
  conversation,
  message,
  now,
  hasSourcesTool,
  appsHtml,
  onAppMessage,
  onOpenResource,
  taskChecks,
  followUpQuestions,
  onFollowUpQuestion,
  renderReplyExtras,
  renderReplyActions,
  isReadOnly = false,
}: AssistantMessageViewProps) {
  const { t } = useLingui()
  const [unavailableApps, setUnavailableApps] = useState<UnavailableApps>(new Map())
  const reportAppFailure = useReportMcpAppFailure(conversation)
  const handleAppStatusChange: McpAppsListProps["onAppStatusChange"] = (
    toolCallId,
    status,
    error,
  ) => {
    setUnavailableApps((current) => {
      const hasCard = status === "loading" || status === "ready"
      // Most cards load and show: nothing to keep of them, and no new render for it.
      if (hasCard && !current.has(toolCallId)) return current
      const next = new Map(current)
      if (hasCard) next.delete(toolCallId)
      else if (status === "retrying") next.set(toolCallId, { status })
      else {
        // Only the address of a sandbox page that did not load helps the person's IT team.
        const sandboxOrigin = error?.step === "sandbox" ? error.sandboxOrigin : undefined
        next.set(toolCallId, { status, sandboxOrigin })
      }
      return next
    })
    // A reply only read is not the reader's conversation: its routes are not theirs to call.
    if (status === "failed" && error && !isReadOnly) {
      reportAppFailure.mutate({ toolCallId, error, isOnline: navigator.onLine })
    }
  }
  const isWriting = isBeingWritten(message, now)
  const isInterrupted =
    message.status === "aborted" || (message.status === "streaming" && !isWriting)
  const text =
    message.mcpApps.length > 0 && !isWriting
      ? replyTextWithApps(message, appsWithoutCard(message.mcpApps, appsHtml, unavailableApps))
      : message.content
  const hasOwnActions = message.status === "completed" && text !== ""
  const appActions = renderReplyActions?.(message) ?? null

  return (
    <Message>
      <MessageContent className="gap-3">
        <ToolSteps toolNames={message.toolNames} isWriting={isWriting} hasText={text !== ""} />
        {message.status === "error" ? <ReplyError message={message} /> : null}
        {message.status !== "error" && text !== "" ? (
          // A passage of a settled reply can be annotated, and the messages after find the
          // passages they quote in it by its id.
          <div {...(isWriting ? {} : { [QUOTABLE_ATTRIBUTE]: message.id })}>
            <Markdown
              isStreaming={isWriting}
              taskStates={taskChecks.statesOf(message.id)}
              // A settled reply's tasks can be ticked once it has the server's id, which the
              // ticks name.
              onTaskToggle={
                isReadOnly || isWriting || isLocalMessageId(message.id)
                  ? undefined
                  : (task) => taskChecks.toggle({ replyId: message.id, ...task })
              }
            >
              {text}
            </Markdown>
          </div>
        ) : null}
        {message.mcpApps.length > 0 && !isWriting ? (
          <McpAppsList
            apps={message.mcpApps}
            appsHtml={appsHtml}
            unavailableApps={unavailableApps}
            onAppMessage={onAppMessage}
            onAppStatusChange={handleAppStatusChange}
          />
        ) : null}
        {message.resources.length > 0 ? (
          <ResourceCards resources={message.resources} onOpenResource={onOpenResource} />
        ) : null}
        {renderReplyExtras?.(message)}
        {hasSourcesTool && message.sources.length > 0 ? (
          <SourcesList conversation={conversation} sources={message.sources} />
        ) : null}
        {followUpQuestions.length > 0 ? (
          <FollowUpQuestions questions={followUpQuestions} onSelect={onFollowUpQuestion} />
        ) : null}
        {isInterrupted ? (
          <p className="text-sm text-muted-foreground">
            <Trans>This reply was interrupted before it finished.</Trans>
          </p>
        ) : null}
        {hasOwnActions || appActions !== null ? (
          <MessageActions>
            {appActions}
            {hasOwnActions ? (
              <>
                <CopyButton text={text} label={t`Copy the reply`} />
                {/* A local reply gets its id once the persisted messages replace it; a reply only
                    read takes no feedback. */}
                {isReadOnly || isLocalMessageId(message.id) ? null : (
                  <>
                    <GoodReplyButton conversation={conversation} agentMessageId={message.id} />
                    <FeedbackDialog conversation={conversation} agentMessageId={message.id} />
                  </>
                )}
                {message.createdAt !== null ? (
                  <RelativeTime
                    moment={message.createdAt}
                    now={now}
                    className="px-1 text-xs font-normal"
                  />
                ) : null}
              </>
            ) : null}
          </MessageActions>
        ) : null}
      </MessageContent>
    </Message>
  )
}

/**
 * The text of a reply that shows apps: its own when it says something, else the text of the
 * tools whose app cannot render, so the person still reads their answer.
 */
function replyTextWithApps(message: ChatMessage, unavailable: ChatMessage["mcpApps"]): string {
  if (hasMeaningfulText(message.content)) return message.content
  return unavailable
    .map((app) => toolResultText(app.toolResult))
    .filter((appText) => appText !== "")
    .join("\n\n")
}
