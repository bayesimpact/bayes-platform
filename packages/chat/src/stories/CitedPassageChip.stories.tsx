import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn, userEvent, within } from "storybook/test"
import { CitedPassageChip } from "../components/CitedPassageChip"

/**
 * A passage the person quoted from a reply, in their message: a yellow chip, the yellow of the
 * passage in the reply, that scrolls to it. A tooltip says so on hover.
 */
const meta = {
  title: "Chat/Message/CitedPassageChip",
  component: CitedPassageChip,
  args: {
    passage: "Pro plan",
    citedKey: "message-1:0",
    isJumpedTo: false,
    onShow: fn(),
  },
} satisfies Meta<typeof CitedPassageChip>

export default meta
type Story = StoryObj<typeof meta>

/** The chip, at rest. */
export const Default: Story = {}

/** The person just jumped here from the passage in the reply: the chip stands out a moment. */
export const JumpedTo: Story = {
  args: { isJumpedTo: true },
}

/** The pointer over the chip: its tooltip. */
export const Hovered: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.hover(await within(canvasElement).findByRole("button"))
  },
}

/** A long passage inside a sentence wraps with the text, its edges kept on each line. */
export const LongPassageInText: Story = {
  args: {
    passage:
      "The Pro plan costs $20 a month. It adds priority support and lets five people share one account.",
  },
  render: (args) => (
    <p className="max-w-sm text-message">
      You wrote <CitedPassageChip {...args} /> but is it the same price for a team?
    </p>
  ),
}
