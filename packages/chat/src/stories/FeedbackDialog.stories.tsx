import type { Meta, StoryObj } from "@storybook/react-vite"
import { fireEvent, userEvent, within } from "storybook/test"
import { FeedbackDialog } from "../components/FeedbackDialog"
import { apiError, mockRoute } from "../test/mock-route"
import { testRoutes } from "../test/test-chat"
import { chatStory } from "./story-api"
import { storyConversation, storyId } from "./story-data"

/**
 * The thumbs-down under a reply, which opens a dialog to report a problem: the person describes
 * it, up to 2,000 characters, and sends it to the people who run the agent.
 */
const meta = {
  title: "Chat/Reply/FeedbackDialog",
  component: FeedbackDialog,
  args: { conversation: storyConversation, agentMessageId: storyId(2) },
} satisfies Meta<typeof FeedbackDialog>

export default meta
type Story = StoryObj<typeof meta>

/** The dialog opens in a portal, outside the story's own element. */
const pageOf = (canvasElement: HTMLElement) => within(canvasElement.ownerDocument.body)

const openDialog = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await userEvent.click(
    await within(canvasElement).findByRole("button", { name: "Report a problem" }),
  )
}

/** Writes a report in the opened dialog and sends it. */
const sendReport = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await openDialog({ canvasElement })
  const page = pageOf(canvasElement)
  const field = await page.findByLabelText("What went wrong?")
  // Typed keys reach the field, but React reads them only from a change event here.
  fireEvent.change(field, { target: { value: "The price is wrong." } })
  await userEvent.click(page.getByRole("button", { name: "Send the report" }))
}

/** The thumbs-down button, closed. */
export const Closed: Story = {}

/** The dialog, open and empty. */
export const Opened: Story = {
  play: openDialog,
}

/** The person sent an empty report: the field says what it needs. */
export const EmptyReport: Story = {
  play: async ({ canvasElement }) => {
    await openDialog({ canvasElement })
    await userEvent.click(
      await pageOf(canvasElement).findByRole("button", { name: "Send the report" }),
    )
  },
}

/** The report was sent: the dialog closes and a toast thanks the person. */
export const Sent: Story = {
  play: sendReport,
}

/** The report is on its way: the send button waits. */
export const Sending: Story = {
  parameters: chatStory({
    handlers: () => [
      mockRoute(testRoutes.conversation.createMessageFeedback, () => new Promise<never>(() => {})),
    ],
  }),
  play: sendReport,
}

/** The API refuses the report: an error toast, and the dialog stays open with the text. */
export const SendFails: Story = {
  parameters: chatStory({
    handlers: () => [mockRoute(testRoutes.conversation.createMessageFeedback, () => apiError(500))],
  }),
  play: sendReport,
}
