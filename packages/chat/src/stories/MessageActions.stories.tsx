import { Bubble, BubbleContent } from "@bayes-platform/app-ui/components/bubble"
import { Button } from "@bayes-platform/app-ui/components/button"
import { Message, MessageContent } from "@bayes-platform/app-ui/components/message"
import { CopyButton } from "@bayes-platform/app-ui/compositions/CopyButton"
import { RelativeTime } from "@bayes-platform/app-ui/compositions/RelativeTime"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { PinIcon } from "lucide-react"
import { MessageActions } from "../components/MessageActions"
import { SHORT_REPLY, storyNow } from "./story-data"

/** Five minutes, in milliseconds. */
const FIVE_MINUTES = 5 * 60_000

/**
 * The actions under a message: they show when the pointer is over the message or the keyboard is
 * in them, and always on a touch screen. They line up with the message, on the right for the
 * person's. Hover the message to see them.
 */
const meta = {
  title: "Chat/Message/MessageActions",
  component: MessageActions,
  args: {
    children: (
      <>
        <CopyButton text={SHORT_REPLY} label="Copy the reply" />
        <RelativeTime
          moment={storyNow() - FIVE_MINUTES}
          now={storyNow()}
          className="px-1 text-xs font-normal"
        />
      </>
    ),
  },
  argTypes: { children: { control: false } },
} satisfies Meta<typeof MessageActions>

export default meta
type Story = StoryObj<typeof meta>

/** Under a reply, on the left. */
export const UnderAReply: Story = {
  render: (args) => (
    <Message>
      <MessageContent>
        <p className="text-message">{SHORT_REPLY}</p>
        <MessageActions {...args} />
      </MessageContent>
    </Message>
  ),
}

/** Under the person's message, on the right. */
export const UnderAMessage: Story = {
  render: (args) => (
    <Message align="end">
      <MessageContent className="gap-1">
        <Bubble align="end" variant="muted">
          <BubbleContent>Which plan should I pick?</BubbleContent>
        </Bubble>
        <MessageActions {...args} />
      </MessageContent>
    </Message>
  ),
}

/** With an action of the app before the chat's own. */
export const WithAnAppAction: Story = {
  args: {
    children: (
      <>
        <Button variant="ghost" size="icon-sm" aria-label="Pin the reply">
          <PinIcon aria-hidden />
        </Button>
        <CopyButton text={SHORT_REPLY} label="Copy the reply" />
      </>
    ),
  },
  render: UnderAReply.render,
}
