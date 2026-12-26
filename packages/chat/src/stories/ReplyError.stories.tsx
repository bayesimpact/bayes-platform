import type { Meta, StoryObj } from "@storybook/react-vite"
import { ReplyError } from "../components/ReplyError"
import { buildReply } from "./story-data"

/**
 * A reply that failed: the server's reason when it gave one, else the chat's own text for each
 * way the app itself failed the reply. Two of them (unreachable, new version) are texts the app
 * gives its chat, here those of the test chat.
 */
const meta = {
  title: "Chat/Reply/ReplyError",
  component: ReplyError,
  args: {
    message: buildReply("The model is overloaded. Try again in a minute.", {
      status: "error",
      failure: null,
    }),
  },
} satisfies Meta<typeof ReplyError>

export default meta
type Story = StoryObj<typeof meta>

/** The server failed the reply and said why: its reason shows. */
export const ServerReason: Story = {}

/** The file attached to the message could not be uploaded (`upload`). */
export const UploadFailed: Story = {
  args: { message: buildReply("", { status: "error", failure: "upload" }) },
}

/** The stream ended before the reply did (`ended`). */
export const StreamEnded: Story = {
  args: { message: buildReply("", { status: "error", failure: "ended" }) },
}

/** The retention rule erased the conversation, which takes no message any more (`expired`). */
export const ConversationExpired: Story = {
  args: { message: buildReply("", { status: "error", failure: "expired" }) },
}

/** The app could not reach the agent (`unreachable`): the app's own text. */
export const AgentUnreachable: Story = {
  args: { message: buildReply("", { status: "error", failure: "unreachable" }) },
}

/** The app could not read the reply, as a new version is out (`contract`): the app's own text. */
export const NewVersion: Story = {
  args: { message: buildReply("", { status: "error", failure: "contract" }) },
}
