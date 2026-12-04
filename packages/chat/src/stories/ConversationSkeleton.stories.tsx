import type { Meta, StoryObj } from "@storybook/react-vite"
import { ConversationSkeleton } from "../components/ConversationSkeleton"

/** A conversation's shape while its messages load: a message, a reply, and the message box. */
const meta = {
  title: "Chat/Conversation/ConversationSkeleton",
  component: ConversationSkeleton,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="flex h-svh">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ConversationSkeleton>

export default meta
type Story = StoryObj<typeof meta>

/** The skeleton, as a conversation's page shows it while its messages load. */
export const Default: Story = {}

/** The skeleton on a phone. */
export const OnAPhone: Story = {
  globals: { viewport: { value: "iphone14", isRotated: false } },
}
