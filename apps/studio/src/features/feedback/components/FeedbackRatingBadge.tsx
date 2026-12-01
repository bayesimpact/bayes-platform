import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { type LucideIcon, ThumbsDownIcon, ThumbsUpIcon } from "lucide-react"
import type { FeedbackRating } from "../feedback-list"

/** How each thing a feedback says reads at a glance: its words, its thumb and its colour. */
const RATINGS = {
  negative: {
    label: msg`Reported problem`,
    icon: ThumbsDownIcon,
    className:
      "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300",
  },
  positive: {
    label: msg({ message: "Good answer", comment: "A feedback that says a reply was good" }),
    icon: ThumbsUpIcon,
    className:
      "border-green-300 bg-green-100 text-green-800 dark:border-green-800 dark:bg-green-900/40 dark:text-green-300",
  },
} satisfies Record<
  FeedbackRating,
  { label: MessageDescriptor; icon: LucideIcon; className: string }
>

export type FeedbackRatingBadgeProps = {
  rating: FeedbackRating
}

/** What a feedback says of a reply, as a mark the eye finds first: a problem in red, a good answer in green. */
export function FeedbackRatingBadge({ rating }: FeedbackRatingBadgeProps) {
  const { i18n } = useLingui()
  const { label, icon: Icon, className } = RATINGS[rating]
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border px-2 text-xs font-medium",
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {i18n._(label)}
    </span>
  )
}
