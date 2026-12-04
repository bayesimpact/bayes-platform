import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, userEvent, within } from "storybook/test"
import { SelectionActions } from "../components/SelectionActions"

/**
 * What a selected passage of a reply offers, in the box under it: copy it, with a check once it
 * is in the clipboard, or annotate it. The box leaves the focus on the page, which keeps the
 * selection: Tab brings the focus into it.
 */
const meta = {
  title: "Chat/Conversation/SelectionActions",
  component: SelectionActions,
  args: { passage: "priority support", onAnnotate: fn() },
  decorators: [
    (Story) => (
      <div className="w-fit rounded-lg bg-popover p-1 shadow-md ring-1 ring-foreground/10">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SelectionActions>

export default meta
type Story = StoryObj<typeof meta>

/** The two actions on a selected passage. */
export const Default: Story = {}

/** The passage is in the clipboard: the copy button shows a check a moment. */
export const Copied: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Copy" }))
  },
}

/** Annotate calls `onAnnotate`, which opens the note on the passage. */
export const Annotate: Story = {
  play: async ({ args, canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Annotate" }))
    await expect(args.onAnnotate).toHaveBeenCalled()
  },
}

/** Tab, pressed anywhere on the page, brings the focus into the box, on its first button. */
export const TabBringsTheFocus: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.tab()
    await expect(within(canvasElement).getByRole("button", { name: "Copy" })).toHaveFocus()
  },
}
