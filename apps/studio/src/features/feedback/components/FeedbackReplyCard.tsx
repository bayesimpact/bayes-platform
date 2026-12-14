import type { MessageFeedbackOutputDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import type { ReactNode } from "react"
import { TraceLink } from "@/components/shared/TraceLink"
import type { ReplyFeedback } from "../feedback-list"
import { FeedbackEntry } from "./FeedbackEntry"
import { ReplyExcerpt } from "./ReplyExcerpt"

export type FeedbackReplyCardProps = {
  reply: ReplyFeedback
  /** The time the page reads its dates from. */
  now: number
  /** Whether the person may read the traces of the platform's sessions. */
  canViewTraces: boolean
  /** What the person can do with one feedback, such as saving the reply as a test case. */
  actionsOf: (feedback: MessageFeedbackOutputDto) => ReactNode
}

/**
 * A reply of the agent and everything people said of it, in one card: what they said first,
 * since it is what the page is read for, then the reply it is about, set back, with the ids
 * that find it again.
 */
export function FeedbackReplyCard({
  reply,
  now,
  canViewTraces,
  actionsOf,
}: FeedbackReplyCardProps) {
  const { agentSessionId, agentMessageId } = reply
  return (
    <li className="overflow-hidden rounded-lg border">
      <ul className="divide-y">
        {reply.feedbacks.map((feedback) => (
          <FeedbackEntry
            key={feedback.id}
            feedback={feedback}
            now={now}
            actions={actionsOf(feedback)}
          />
        ))}
      </ul>
      <div className="flex flex-col gap-2 border-t bg-muted/40 p-4">
        <p className="text-xs font-medium text-muted-foreground">
          <Trans comment="Heads the reply of the agent a feedback is about">Agent's reply</Trans>
        </p>
        <ReplyExcerpt content={reply.content} />
        {/* Each id is selected whole by a click, to copy it. */}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>
            <Trans>
              Session ID: <span className="font-mono select-all">{agentSessionId}</span>
            </Trans>
          </span>
          <span>
            <Trans>
              Message ID: <span className="font-mono select-all">{agentMessageId}</span>
            </Trans>
          </span>
          <TraceLink traceUrl={canViewTraces ? reply.traceUrl : undefined} />
        </p>
      </div>
    </li>
  )
}
