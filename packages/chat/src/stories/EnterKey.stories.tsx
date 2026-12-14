import type { Meta, StoryObj } from "@storybook/react-vite"
import { EnterKey } from "../components/EnterKey"

/** The Enter key, drawn as ↵, and named "Enter" for screen readers. */
const meta = {
  title: "Chat/Message box/EnterKey",
  component: EnterKey,
} satisfies Meta<typeof EnterKey>

export default meta
type Story = StoryObj<typeof meta>

/** The key alone. */
export const Default: Story = {}

/** With classes of the page, as the message box gives it a margin (`className`). */
export const WithClassName: Story = {
  args: { className: "ml-2 bg-primary text-primary-foreground" },
}

/** In a line of text, as the hint of the message box reads. */
export const InText: Story = {
  render: (args) => (
    <p className="flex items-center gap-1 text-muted-foreground">
      <EnterKey {...args} /> to send
    </p>
  ),
}
