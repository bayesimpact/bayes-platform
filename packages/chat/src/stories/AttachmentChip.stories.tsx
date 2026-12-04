import type { Meta, StoryObj } from "@storybook/react-vite"
import { AttachmentChip } from "../components/AttachmentChip"
import { apiError, mockRoute } from "../test/mock-route"
import { testRoutes } from "../test/test-chat"
import { chatStory } from "./story-api"
import { storyConversation, storyId } from "./story-data"

/**
 * The file a person attached to a message. Its name shows while the message is local; a saved
 * message reads "Attachment", since the API does not send the name back, and its file opens in a
 * new tab.
 */
const meta = {
  title: "Chat/Message/AttachmentChip",
  component: AttachmentChip,
  args: {
    conversation: storyConversation,
    attachment: { documentId: storyId(701), fileName: null },
  },
} satisfies Meta<typeof AttachmentChip>

export default meta
type Story = StoryObj<typeof meta>

/** The file of a saved message: "Attachment", and a button that opens it. */
export const Saved: Story = {}

/** The file of a message still local, not uploaded yet: its name, and nothing to open. */
export const Local: Story = {
  args: { attachment: { documentId: null, fileName: "invoice-march.pdf" } },
}

/** The file of a local message, uploaded: its name, and the button that opens it. */
export const LocalUploaded: Story = {
  args: { attachment: { documentId: storyId(701), fileName: "invoice-march.pdf" } },
}

/** A long name is cut short. */
export const LongName: Story = {
  args: {
    attachment: {
      documentId: null,
      fileName:
        "invoice-march-2026-team-plan-five-seats-with-priority-support-and-yearly-billing.pdf",
    },
  },
}

/** The file cannot be opened: a click shows a toast that says so. */
export const OpenFails: Story = {
  parameters: chatStory({
    handlers: () => [mockRoute(testRoutes.conversation.getAttachmentUrl, () => apiError(500))],
  }),
}
