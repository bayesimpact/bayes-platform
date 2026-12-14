import { useId, useMemo, useState } from "react"
import {
  ANNOTATION_LAYER_ATTRIBUTE,
  type Annotation,
  QUOTABLE_ATTRIBUTE,
  saveAnnotation,
} from "../annotation"
import { QuoteReplyPopover } from "../components/QuoteReplyPopover"
import type { ReplyClick } from "../hooks/use-settled-selection"
import { PASSAGE_REPLY_TEXT, rangesOf } from "./passage-data"
import { storyId } from "./story-data"

export type QuoteReplyStageProps = {
  /** The annotations already waiting for the next message: a passage of the reply and its note. */
  initialNotes: { passage: string; note: string }[]
  /** The number of the first annotation, after the passages the messages quote. */
  firstNumber: number
  /** Called with each annotation the box saves, as the conversation keeps it. */
  onSave: (annotation: Annotation) => void
  /** A click on the text of the reply, off the annotations. */
  onReplyClick: (click: ReplyClick) => void
}

/** The id of the reply the stage shows. */
const REPLY_ID = storyId(2000)

/**
 * A reply in its layer of messages, as the conversation renders it, under the box that copies or
 * annotates a passage, and a message box the focus goes back to. It keeps the annotations as
 * the conversation does, from the notes it starts with.
 */
export function QuoteReplyStage({
  initialNotes,
  firstNumber,
  onSave,
  onReplyClick,
}: QuoteReplyStageProps) {
  const messageBoxId = useId()
  const [layer, setLayer] = useState<HTMLElement | null>(null)
  const [reply, setReply] = useState<HTMLElement | null>(null)
  // The annotations it starts with, once the reply is on the page and its passages are found.
  const initialAnnotations = useMemo(
    () =>
      layer && reply
        ? initialNotes.flatMap(({ passage, note }, index): Annotation[] => {
            const [range] = rangesOf(reply, [passage])
            return range
              ? [{ id: `initial-${index}`, passage, note, range, layer, reply, occurrence: 1 }]
              : []
          })
        : [],
    [layer, reply, initialNotes],
  )
  const [saved, setSaved] = useState<Annotation[] | null>(null)
  const annotations = saved ?? initialAnnotations

  const handleSave = (annotation: Annotation) => {
    onSave(annotation)
    setSaved(saveAnnotation(annotations, annotation))
  }

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <QuoteReplyPopover
        annotations={annotations}
        onSave={handleSave}
        messageBoxId={messageBoxId}
        firstNumber={firstNumber}
        onReplyClick={onReplyClick}
      >
        <div ref={setLayer} className="relative" {...{ [ANNOTATION_LAYER_ATTRIBUTE]: "" }}>
          <div ref={setReply} {...{ [QUOTABLE_ATTRIBUTE]: REPLY_ID }}>
            <p className="text-message leading-7">{PASSAGE_REPLY_TEXT}</p>
          </div>
        </div>
      </QuoteReplyPopover>
      <textarea
        id={messageBoxId}
        aria-label="Message box"
        placeholder="The message box: the focus comes back here once a note closes"
        className="rounded-xl border p-3 text-sm"
        rows={2}
      />
    </div>
  )
}
