import { type ReactNode, useState } from "react"
import { ANNOTATION_LAYER_ATTRIBUTE } from "../annotation"
import type { ChatMessage } from "../chat-messages"
import { ChatMessageView } from "../components/ChatMessageView"
import { CitedPassageBadges } from "../components/CitedPassageBadges"
import { type CitedPassages, useCitedPassages } from "../hooks/use-cited-passages"
import { type TaskChecks, useTaskChecks } from "../hooks/use-task-checks"
import { noAppsHtml } from "./stage-defaults"
import { storyConversation, storyNow } from "./story-data"

export type MessageStageProps = {
  /** The message the story shows, which the stage's hooks read with the others. */
  subject: ChatMessage
  /** The messages shown before it, such as the reply a message quotes. */
  before?: ChatMessage[]
  /** The messages shown after it, such as a message that ticks the tasks of a reply. */
  after?: ChatMessage[]
  /** Renders the subject, with the passages and the ticks of the whole stage. */
  children: (stage: { citedPassages: CitedPassages; taskChecks: TaskChecks }) => ReactNode
}

/**
 * A few messages of a conversation around the one a story shows, as `ConversationView` renders
 * them: in a layer the quoted passages are found in, with the hooks of the passages and of the
 * ticked tasks over all of them.
 */
export function MessageStage({ subject, before = [], after = [], children }: MessageStageProps) {
  const messages = [...before, subject, ...after]
  const [layer, setLayer] = useState<HTMLElement | null>(null)
  const citedPassages = useCitedPassages(messages, layer)
  const taskChecks = useTaskChecks(messages)
  const now = storyNow()

  const renderContext = (message: ChatMessage) => (
    <ChatMessageView
      key={message.id}
      conversation={storyConversation}
      message={message}
      now={now}
      hasSourcesTool
      appsHtml={noAppsHtml}
      onAppMessage={() => {}}
      onOpenResource={() => {}}
      citedPassages={citedPassages}
      taskChecks={taskChecks}
      followUpQuestions={[]}
      onFollowUpQuestion={() => {}}
    />
  )

  return (
    <div
      ref={setLayer}
      className="relative mx-auto flex w-full max-w-3xl flex-col gap-6"
      {...{ [ANNOTATION_LAYER_ATTRIBUTE]: "" }}
    >
      {layer ? <CitedPassageBadges citedPassages={citedPassages} layer={layer} /> : null}
      {before.map(renderContext)}
      {children({ citedPassages, taskChecks })}
      {after.map(renderContext)}
    </div>
  )
}
