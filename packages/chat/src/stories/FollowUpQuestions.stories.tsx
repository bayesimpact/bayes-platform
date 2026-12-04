import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { FollowUpQuestions } from "../components/FollowUpQuestions"
import { followUpQuestions } from "./story-data"

/** The questions a reply suggests, as buttons: a click sends one as the next message. */
const meta = {
  title: "Chat/Reply/FollowUpQuestions",
  component: FollowUpQuestions,
  args: { questions: followUpQuestions.slice(0, 3), onSelect: fn() },
} satisfies Meta<typeof FollowUpQuestions>

export default meta
type Story = StoryObj<typeof meta>

/** Three short questions. */
export const Default: Story = {}

/** One question alone. */
export const OneQuestion: Story = {
  args: { questions: followUpQuestions.slice(0, 1) },
}

/** The most questions an agent allows, four, the last one long enough to wrap. */
export const MostQuestions: Story = {
  args: { questions: followUpQuestions },
}

/** A narrow column, as on a phone: the buttons wrap onto several lines. */
export const Narrow: Story = {
  args: { questions: followUpQuestions },
  decorators: [
    (Story) => (
      <div className="max-w-80">
        <Story />
      </div>
    ),
  ],
}
