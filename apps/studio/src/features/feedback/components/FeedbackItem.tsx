import { Markdown } from "@bayes-platform/chat"
import { fullDateTimeOf } from "@bayes-platform/frontend-lib"
import type { MessageFeedbackOutputDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { ThumbsDownIcon, ThumbsUpIcon } from "lucide-react"
import type { ReactNode } from "react"
import { TraceLink } from "@/components/shared/TraceLink"

export type FeedbackItemProps = {
  feedback: MessageFeedbackOutputDto
  /** Whether the person may read the traces of the platform's sessions. */
  canViewTraces: boolean
  /** Shown beside the link to the trace, such as saving the reply as a test case. */
  actions?: ReactNode
}

/**
 * A feedback on a reply of the agent: the reply, with the ids that find it again, then what the
 * person said of it and when.
 */
export function FeedbackItem({ feedback, canViewTraces, actions }: FeedbackItemProps) {
  const { i18n } = useLingui()
  const { agentSessionId, agentMessageId } = feedback
  const createdAt = fullDateTimeOf(feedback.createdAt, i18n.locale)
  const isPositive = feedback.rating === "positive"
  return (
    <li className="flex flex-col gap-4 py-6">
      <div className="rounded-md border p-4 text-sm">
        <Markdown>{feedback.agentMessageContent}</Markdown>
        <p className="mt-2 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          <span>
            <Trans>Session ID: {agentSessionId}</Trans>
          </span>
          <span>
            <Trans>Message ID: {agentMessageId}</Trans>
          </span>
        </p>
      </div>
      <div className="flex flex-col gap-3 rounded-md bg-muted/50 p-4">
        <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          {isPositive ? (
            <ThumbsUpIcon aria-hidden className="size-4" />
          ) : (
            <ThumbsDownIcon aria-hidden className="size-4" />
          )}
          <span>
            {isPositive ? (
              <Trans comment="A feedback that says a reply was good">Good answer</Trans>
            ) : (
              <Trans>Reported problem</Trans>
            )}{" "}
            • {createdAt}
          </span>
        </p>
        {/* A thumb up usually comes with no text. */}
        {feedback.content !== "" ? <p className="text-base">{feedback.content}</p> : null}
        <div className="flex flex-wrap items-center gap-2 empty:hidden">
          <TraceLink traceUrl={canViewTraces ? feedback.traceUrl : undefined} />
          {actions}
        </div>
      </div>
    </li>
  )
}
