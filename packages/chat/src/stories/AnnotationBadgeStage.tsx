import { clearQuoteHighlights, showQuoteHighlights } from "@bayes-platform/frontend-lib"
import { cn } from "cn"
import { useEffect, useMemo, useState } from "react"
import { AnnotationBadge } from "../components/AnnotationBadge"
import { PASSAGE_REPLY_TEXT, rangesOf } from "./passage-data"

export type AnnotationBadgeStageProps = {
  /** The passages of the reply that get a bubble, each at the end of its first occurrence. */
  passages: string[]
  /** The number of the first bubble; the next ones follow. */
  firstNumber: number
  /** What a bubble does, as a screen reader names it. */
  label: string
  onOpen: () => void
  /** A narrow reply, whose passages wrap over two lines. */
  isNarrow?: boolean
}

/**
 * A reply with highlighted passages and the bubble of each one's number, drawn in the element
 * that holds the reply, as the conversation draws them in its layer of messages.
 */
export function AnnotationBadgeStage({
  passages,
  firstNumber,
  label,
  onOpen,
  isNarrow = false,
}: AnnotationBadgeStageProps) {
  const [layer, setLayer] = useState<HTMLElement | null>(null)
  // The same ranges from one render to the next: each bubble measures its own again when it changes.
  const ranges = useMemo(() => rangesOf(layer, passages), [layer, passages])

  // The highlights live in the browser's CSS highlights, outside React.
  useEffect(() => {
    showQuoteHighlights(ranges)
    return () => clearQuoteHighlights()
  }, [ranges])

  return (
    <div ref={setLayer} className={cn("relative", isNarrow ? "max-w-56" : "max-w-xl")}>
      <p className="text-message leading-7">{PASSAGE_REPLY_TEXT}</p>
      {layer
        ? ranges.map((range, index) => (
            <AnnotationBadge
              // biome-ignore lint/suspicious/noArrayIndexKey: the passages keep their order.
              key={index}
              range={range}
              layer={layer}
              number={firstNumber + index}
              label={label}
              onOpen={onOpen}
            />
          ))
        : null}
    </div>
  )
}
