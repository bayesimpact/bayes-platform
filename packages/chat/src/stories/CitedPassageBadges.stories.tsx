import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"
import { annotationLine } from "../annotation"
import type { ChatMessage } from "../chat-messages"
import { CitedPassagesStage, type CitedPassagesStageProps } from "./CitedPassagesStage"
import { PASSAGE_REPLY_TEXT } from "./passage-data"
import { buildReply, buildUserMessage, storyId } from "./story-data"

const REPLY_ID = storyId(3001)

/** A question, the reply to it, then one message per list of passages, each quoting them. */
function conversationQuoting(quotes: string[][], { namesReply = true } = {}): ChatMessage[] {
  return [
    buildUserMessage("Which plan should I pick?", { id: storyId(3000) }),
    buildReply(PASSAGE_REPLY_TEXT, { id: REPLY_ID }),
    ...quotes.map((passages, index) =>
      buildUserMessage(
        passages
          .map((passage) =>
            annotationLine(
              passage,
              "Can you say more?",
              namesReply ? { replyId: REPLY_ID, occurrence: 1 } : null,
            ),
          )
          .join("\n"),
        { id: storyId(3100 + index) },
      ),
    ),
  ]
}

/**
 * The numbers of the passages the person's messages quoted, kept on their reply once sent: each
 * bubble jumps to the chip of the message that sent it, and each chip back to its passage. They
 * are numbered in order across the messages.
 */
const meta = {
  title: "Chat/Conversation/CitedPassageBadges",
  render: (args) => <CitedPassagesStage {...args} />,
  args: { messages: conversationQuoting([["priority support"]]) },
} satisfies Meta<CitedPassagesStageProps>

export default meta
type Story = StoryObj<typeof meta>

/** One message quoted one passage: its number on the reply, its chip in the message. */
export const Default: Story = {}

/** One message quoted three passages: numbered 1 to 3. */
export const SeveralPassages: Story = {
  args: { messages: conversationQuoting([["Pro plan", "priority support", "Billing tab"]]) },
}

/** Two messages quoted passages: the numbers go on from one message to the next. */
export const AcrossMessages: Story = {
  args: { messages: conversationQuoting([["Pro plan"], ["priority support", "Billing tab"]]) },
}

/**
 * An older message that does not name its reply: the passage is searched in the replies before
 * it, the nearest first.
 */
export const MessageWithoutItsReply: Story = {
  args: { messages: conversationQuoting([["Billing tab"]], { namesReply: false }) },
}

/**
 * A passage the reply no longer holds gets no number, and its chip shows as plain code that jumps
 * nowhere; the number after it still counts it.
 */
export const PassageNotFound: Story = {
  args: { messages: conversationQuoting([["yearly discount", "priority support"]]) },
}

/** A click on a number jumps to the chip of the message that quoted it, which stands out. */
export const JumpToChip: Story = {
  args: SeveralPassages.args,
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole(
        "button",
        { name: "Show annotation 2 in its message" },
        // The passages are found once the reply is drawn, on the browser's next frame.
        { timeout: 5000 },
      ),
    )
  },
}
