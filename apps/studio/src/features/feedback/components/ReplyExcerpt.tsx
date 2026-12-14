import { Button } from "@bayes-platform/app-ui/components/button"
import { Markdown } from "@bayes-platform/chat"
import { Trans } from "@lingui/react/macro"
import { cn } from "cn"
import { useState } from "react"

/** A reply past this many characters or lines shows its start, and the rest when asked. */
const LONG_REPLY_CHARACTERS = 400
const LONG_REPLY_LINES = 8

export type ReplyExcerptProps = {
  /** The reply, in Markdown. */
  content: string
}

/**
 * A reply of the agent under the feedback it got: whole when short, and its start when long, so
 * a long reply does not push the next feedback off the page. The person opens the rest.
 */
export function ReplyExcerpt({ content }: ReplyExcerptProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const isLong =
    content.length > LONG_REPLY_CHARACTERS || content.split("\n").length > LONG_REPLY_LINES
  return (
    <div className="flex flex-col items-start gap-1">
      <div className={cn("w-full text-sm", isLong && !isExpanded && "max-h-32 overflow-hidden")}>
        <Markdown>{content}</Markdown>
      </div>
      {isLong ? (
        <Button
          type="button"
          variant="link"
          size="xs"
          className="px-0"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
        >
          {isExpanded ? <Trans>Show less</Trans> : <Trans>Show more</Trans>}
        </Button>
      ) : null}
    </div>
  )
}
