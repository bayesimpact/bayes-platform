import type { ReactNode } from "react"
import type { ChatMessage } from "../chat-messages"
import { MessageStage } from "./MessageStage"

/** The messages a story sets around its message, in its `stage` parameter. */
export type StageParameters = { before?: ChatMessage[]; after?: ChatMessage[] }

/** The `parameters` of a story whose message stands among others, typed. */
export const stage = (parameters: StageParameters) => ({ stage: parameters })

type StagedArgs = { message: ChatMessage }

/**
 * The `render` of a story of one message: the component on its stage, with the passages and the
 * ticks of the stage in place of the idle ones of its args.
 */
export function renderOnStage<TArgs extends StagedArgs>(Component: (props: TArgs) => ReactNode) {
  return (args: TArgs, { parameters }: { parameters: { stage?: StageParameters } }) => (
    <MessageStage
      subject={args.message}
      before={parameters.stage?.before}
      after={parameters.stage?.after}
    >
      {(live) => <Component {...args} {...live} />}
    </MessageStage>
  )
}
