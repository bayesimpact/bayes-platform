import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"
import { GoodReplyButton } from "../components/GoodReplyButton"
import { apiError, mockRoute } from "../test/mock-route"
import { testRoutes } from "../test/test-chat"
import { chatStory } from "./story-api"
import { storyConversation, storyId } from "./story-data"

/**
 * The thumbs-up under a reply: one click sends it, with a toast, and the button stays pressed; a
 * second click sends nothing.
 */
const meta = {
  title: "Chat/Reply/GoodReplyButton",
  component: GoodReplyButton,
  args: { conversation: storyConversation, agentMessageId: storyId(2) },
} satisfies Meta<typeof GoodReplyButton>

export default meta
type Story = StoryObj<typeof meta>

const clickThumbsUp = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await userEvent.click(await within(canvasElement).findByRole("button", { name: "Good reply" }))
}

/** The button, before any click. */
export const Default: Story = {}

/** The thumbs-up was sent: the button stays pressed, filled, and a toast thanks the person. */
export const Sent: Story = {
  play: clickThumbsUp,
}

/** The thumbs-up is on its way: the button waits. */
export const Sending: Story = {
  parameters: chatStory({
    handlers: () => [
      mockRoute(testRoutes.conversation.createMessageFeedback, () => new Promise<never>(() => {})),
    ],
  }),
  play: clickThumbsUp,
}

/** The API refuses the thumbs-up: an error toast, and the button can be clicked again. */
export const SendFails: Story = {
  parameters: chatStory({
    handlers: () => [mockRoute(testRoutes.conversation.createMessageFeedback, () => apiError(500))],
  }),
  play: clickThumbsUp,
}
