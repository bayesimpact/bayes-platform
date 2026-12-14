import { useState } from "react"
import { ANNOTATION_LAYER_ATTRIBUTE, QUOTABLE_ATTRIBUTE } from "../annotation"
import type { ChatMessage } from "../chat-messages"
import { CitedPassageBadges } from "../components/CitedPassageBadges"
import { UserMessageText } from "../components/UserMessageText"
import { useCitedPassages } from "../hooks/use-cited-passages"

export type CitedPassagesStageProps = {
  /** The conversation: replies render as plain text, the person's messages with their chips. */
  messages: ChatMessage[]
}

/**
 * A conversation in its layer of messages, as `ConversationView` renders it, with the numbers of
 * the passages its messages quote drawn on their replies. A number jumps to its chip, and a chip
 * to its passage.
 */
export function CitedPassagesStage({ messages }: CitedPassagesStageProps) {
  const [layer, setLayer] = useState<HTMLElement | null>(null)
  const citedPassages = useCitedPassages(messages, layer)
  return (
    <div
      ref={setLayer}
      className="relative flex max-w-xl flex-col gap-6"
      {...{ [ANNOTATION_LAYER_ATTRIBUTE]: "" }}
    >
      {layer ? <CitedPassageBadges citedPassages={citedPassages} layer={layer} /> : null}
      {messages.map((message) =>
        message.role === "user" ? (
          <div key={message.id} className="ml-auto max-w-[80%] rounded-2xl bg-muted px-4 py-2">
            <UserMessageText
              messageId={message.id}
              content={message.content}
              citedPassages={citedPassages}
            />
          </div>
        ) : (
          <div key={message.id} {...{ [QUOTABLE_ATTRIBUTE]: message.id }}>
            <p className="text-message leading-7">{message.content}</p>
          </div>
        ),
      )}
    </div>
  )
}
