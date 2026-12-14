import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, userEvent, within } from "storybook/test"
import { AnnotationBadgeStage, type AnnotationBadgeStageProps } from "./AnnotationBadgeStage"

/**
 * The number of an annotation, in a small yellow bubble raised at the end of its passage. It
 * scrolls with the conversation; a click opens the note again while it waits, or jumps to the
 * message that sent it. The stage finds each passage in a reply and gives the bubble its range
 * and its layer.
 */
const meta = {
  title: "Chat/Conversation/AnnotationBadge",
  render: (args) => <AnnotationBadgeStage {...args} />,
  args: {
    passages: ["Pro plan"],
    firstNumber: 1,
    label: "Edit annotation 1",
    onOpen: fn(),
    isNarrow: false,
  },
} satisfies Meta<AnnotationBadgeStageProps>

export default meta
type Story = StoryObj<typeof meta>

/** One annotation: its bubble at the end of the passage, as an exponent. */
export const Default: Story = {}

/** Several annotations of one reply, numbered in their order. */
export const Several: Story = {
  args: { passages: ["Pro plan", "priority support", "Billing tab"] },
}

/** A number of two digits widens the round bubble into a pill. */
export const TwoDigits: Story = {
  args: { passages: ["priority support"], firstNumber: 12 },
}

/** A passage that wraps over two lines: the bubble stands at the end of its last line. */
export const PassageOnTwoLines: Story = {
  args: {
    passages: ["lets five people share one account"],
    isNarrow: true,
  },
}

/** A click on the bubble calls `onOpen`. */
export const Click: Story = {
  play: async ({ args, canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole("button", { name: args.label }))
    await expect(args.onOpen).toHaveBeenCalled()
  },
}
