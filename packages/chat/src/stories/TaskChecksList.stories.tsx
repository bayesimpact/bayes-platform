import type { Meta, StoryObj } from "@storybook/react-vite"
import { TaskChecksList } from "../components/TaskChecksList"
import { storyId } from "./story-data"

const REPLY_ID = storyId(100)

/**
 * The tasks of a reply a person's message ticked or unticked, under its text: the lines that
 * carry them are hidden.
 */
const meta = {
  title: "Chat/Message/TaskChecksList",
  component: TaskChecksList,
  args: {
    checks: [
      { replyId: REPLY_ID, item: 1, isChecked: true, text: "Open the Billing tab" },
      { replyId: REPLY_ID, item: 2, isChecked: true, text: "Pick the Pro plan" },
      { replyId: REPLY_ID, item: 3, isChecked: false, text: "Check your payment method" },
    ],
  },
} satisfies Meta<typeof TaskChecksList>

export default meta
type Story = StoryObj<typeof meta>

/** Tasks ticked and one unticked. */
export const Mixed: Story = {}

/** Every task ticked. */
export const AllTicked: Story = {
  args: {
    checks: [
      { replyId: REPLY_ID, item: 1, isChecked: true, text: "Open the Billing tab" },
      { replyId: REPLY_ID, item: 2, isChecked: true, text: "Pick the Pro plan" },
    ],
  },
}

/** Tasks the person unticked again. */
export const AllUnticked: Story = {
  args: {
    checks: [
      { replyId: REPLY_ID, item: 1, isChecked: false, text: "Open the Billing tab" },
      { replyId: REPLY_ID, item: 2, isChecked: false, text: "Pick the Pro plan" },
    ],
  },
}

/** A long task wraps, its box at the top. */
export const LongTask: Story = {
  args: {
    checks: [
      {
        replyId: REPLY_ID,
        item: 1,
        isChecked: true,
        text: "Invite your team from the Members tab, then give each person the seat of the plan they need and send them the link to sign in",
      },
    ],
  },
  render: (args) => (
    <div className="max-w-sm">
      <TaskChecksList {...args} />
    </div>
  ),
}
