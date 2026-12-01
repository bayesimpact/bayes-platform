import { RelativeTime } from "@bayes-platform/app-ui/compositions/RelativeTime"
import type { MessageFeedbackOutputDto } from "@bayes-platform/studio-contracts"
import type { ReactNode } from "react"
import { FeedbackRatingBadge } from "./FeedbackRatingBadge"

export type FeedbackEntryProps = {
  feedback: MessageFeedbackOutputDto
  /** The time the page reads its dates from. */
  now: number
  /** What the person can do with the feedback, such as saving the reply as a test case. */
  actions?: ReactNode
}

/**
 * What one person said of a reply: whether it was good or has a problem, when, and what they
 * wrote. The words they wrote are what a reviewer reads first, so they are the largest.
 */
export function FeedbackEntry({ feedback, now, actions }: FeedbackEntryProps) {
  return (
    <li className="flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <FeedbackRatingBadge rating={feedback.rating} />
        <RelativeTime moment={feedback.createdAt} now={now} className="text-xs" />
        <div className="ml-auto flex items-center gap-2 empty:hidden">{actions}</div>
      </div>
      {/* A thumb up usually comes with no text. */}
      {feedback.content !== "" ? (
        <p className="text-base break-words whitespace-pre-wrap">{feedback.content}</p>
      ) : null}
    </li>
  )
}
