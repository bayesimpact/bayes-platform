import type { Meta, StoryObj } from "@storybook/react-vite"
import { InlineCode } from "../components/InlineCode"

/**
 * Code or a quoted passage inside a line of text, in the same chip everywhere: a reply's inline
 * code, the passages a person quotes, and the message box as they write.
 */
const meta = {
  title: "Chat/Markdown/InlineCode",
  component: InlineCode,
  args: { children: "plan_id" },
  render: (args) => (
    <p className="max-w-md text-message leading-relaxed">
      Set the <InlineCode {...args} /> field to the plan you want, then save.
    </p>
  ),
} satisfies Meta<typeof InlineCode>

export default meta
type Story = StoryObj<typeof meta>

/** Code in a line of a reply. */
export const Default: Story = {}

/** A passage quoted from a reply takes its yellow (`className`), as the chips of a message do. */
export const QuotedPassage: Story = {
  args: {
    children: "priority support",
    className: "border-annotation/50 bg-quote-mark",
  },
}

/** A long chip that wraps keeps its edges on each line. */
export const Wrapping: Story = {
  args: {
    children:
      "the Pro plan adds priority support and lets five people share one account each month",
  },
}

/** In a heading, a little smaller than the text around it. */
export const InHeading: Story = {
  render: (args) => (
    <h2 className="text-xl font-semibold">
      The <InlineCode {...args} /> field
    </h2>
  ),
}
