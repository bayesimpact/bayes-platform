import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { ListenButton } from "../components/ListenButton"
import { apiError, mockRoute } from "../test/mock-route"
import { testRoutes } from "../test/test-chat"
import { chatStory } from "./story-api"
import { storyConversation } from "./story-data"

/**
 * Reads one of the agent's replies aloud: the first click asks the platform for its audio, then
 * the button pauses and resumes it. One reply plays at a time. The stories play a few notes in
 * place of a voice.
 */
const meta = {
  title: "Chat/Message/ListenButton",
  component: ListenButton,
  args: { conversation: storyConversation, agentMessageId: crypto.randomUUID() },
} satisfies Meta<typeof ListenButton>

export default meta
type Story = StoryObj<typeof meta>

/** Before a click: a speaker, "Listen to the reply". */
export const Idle: Story = {}

/** A click: the button waits for the audio, then plays it and offers to pause. */
export const Playing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Listen to the reply" }))
    await waitFor(
      () => expect(canvas.getByRole("button", { name: "Pause the reading" })).toBeVisible(),
      { timeout: 3000 },
    )
  },
}

/** The platform cannot give the audio: a toast says so, and the button can try again. */
export const Failed: Story = {
  parameters: chatStory({
    handlers: () => [mockRoute(testRoutes.conversation.getReplySpeechUrl, () => apiError(503))],
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Listen to the reply" }))
  },
}
