import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"
import { UserMessageText } from "../components/UserMessageText"
import { MessageStage } from "./MessageStage"
import { type StageParameters, stage } from "./message-stage-render"
import { idleCitedPassages } from "./stage-defaults"
import {
  buildReply,
  buildUserMessage,
  LONG_USER_MESSAGE,
  quotingMessage,
  SHORT_REPLY,
  storyId,
  TASKS_REPLY,
  tickingMessage,
} from "./story-data"

/** The id of the person's message in these stories. */
const MESSAGE_ID = storyId(99)

/**
 * The text of the person's message: code between backticks and passages quoted from a reply show
 * as chips, a long text folds past about ten lines, and the tasks it ticked are listed under it.
 */
const meta = {
  title: "Chat/Message/UserMessageText",
  component: UserMessageText,
  argTypes: { citedPassages: { table: { disable: true } } },
  args: {
    messageId: MESSAGE_ID,
    content: "Which plan should I pick for a team of five?",
    citedPassages: idleCitedPassages,
  },
  render: (args, { parameters }) => {
    const stageParameters: StageParameters | undefined = parameters.stage
    return (
      <MessageStage
        subject={buildUserMessage(args.content, { id: args.messageId })}
        before={stageParameters?.before}
      >
        {({ citedPassages }) => (
          <div className="ml-auto max-w-md rounded-2xl bg-muted px-4 py-2.5">
            <UserMessageText {...args} citedPassages={citedPassages} />
          </div>
        )}
      </MessageStage>
    )
  },
} satisfies Meta<typeof UserMessageText>

export default meta
type Story = StoryObj<typeof meta>

/** Plain text, its line breaks kept. */
export const PlainText: Story = {
  args: { content: "Which plan should I pick?\nWe are a team of five." },
}

/** Code between backticks shows as a chip. */
export const InlineCode: Story = {
  args: { content: "What does `plan.seats` hold, and can I set `renews` myself?" },
}

/** A long text folds past about ten lines, fading out, with a button that lets it out. */
export const Long: Story = {
  args: { content: LONG_USER_MESSAGE },
}

/** The long text, let out in full: the button folds it back. */
export const LongUnfolded: Story = {
  args: { content: LONG_USER_MESSAGE },
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole("button", { name: "Show more" }))
  },
}

/**
 * Passages quoted from the reply above, found there: yellow chips that jump to the passage, which
 * keeps its number in the reply.
 */
export const QuotedPassagesFound: Story = {
  args: { content: quotingMessage(storyId(100)) },
  parameters: stage({ before: [buildReply(SHORT_REPLY)] }),
}

/** Passages quoted from a reply that is not in the conversation: plain chips that jump nowhere. */
export const QuotedPassagesNotFound: Story = {
  args: { content: quotingMessage(storyId(100)) },
}

/** A message that only ticks tasks: the list stands alone. */
export const TaskChecksOnly: Story = {
  args: { content: tickingMessage(storyId(100)).split("\n").slice(0, 3).join("\n") },
  parameters: stage({ before: [buildReply(TASKS_REPLY)] }),
}

/** A message that ticks tasks and says a word: the list stands under the text. */
export const TaskChecksWithText: Story = {
  args: { content: tickingMessage(storyId(100)) },
  parameters: stage({ before: [buildReply(TASKS_REPLY)] }),
}
