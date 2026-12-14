import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { ChatMessageView } from "../components/ChatMessageView"
import { renderOnStage, stage } from "./message-stage-render"
import { idleCitedPassages, idleTaskChecks, noAppsHtml, stageArgTypes } from "./stage-defaults"
import {
  buildReply,
  buildUserMessage,
  LONG_USER_MESSAGE,
  quotingMessage,
  SHORT_REPLY,
  storyConversation,
  storyId,
  storyNow,
  TASKS_REPLY,
  tickingMessage,
} from "./story-data"

/**
 * One message of a conversation: the person's in a bubble on the right, with its file and its
 * actions, or the agent's reply, which `AssistantMessageView` draws. Hover a message to see its
 * actions.
 */
const meta = {
  title: "Chat/Message/ChatMessageView",
  component: ChatMessageView,
  argTypes: stageArgTypes,
  args: {
    conversation: storyConversation,
    message: buildUserMessage("Which plan should I pick for a team of five?"),
    now: storyNow(),
    hasSourcesTool: true,
    appsHtml: noAppsHtml,
    onAppMessage: fn(),
    onOpenResource: fn(),
    citedPassages: idleCitedPassages,
    taskChecks: idleTaskChecks,
    followUpQuestions: [],
    onFollowUpQuestion: fn(),
    isReadOnly: false,
  },
  render: renderOnStage(ChatMessageView),
} satisfies Meta<typeof ChatMessageView>

export default meta
type Story = StoryObj<typeof meta>

/** The person's message, with when it was sent and the button that copies it. */
export const UserMessage: Story = {}

/** A message the server has not dated yet: no time beside the copy button. */
export const UserMessageWithoutTime: Story = {
  args: { message: buildUserMessage("Which plan should I pick?", { createdAt: null }) },
}

/** A file attached to a message still local: its name shows, and it does not open yet. */
export const UserMessageWithLocalFile: Story = {
  args: {
    message: buildUserMessage("Here is my last invoice.", {
      attachment: { documentId: null, fileName: "invoice-march.pdf" },
    }),
  },
}

/** A file attached to a saved message: the API does not send its name back, and it opens. */
export const UserMessageWithSavedFile: Story = {
  args: {
    message: buildUserMessage("Here is my last invoice.", {
      attachment: { documentId: storyId(701), fileName: null },
    }),
  },
}

/** A long message folds past about ten lines, with a button that lets it out. */
export const LongUserMessage: Story = {
  args: { message: buildUserMessage(LONG_USER_MESSAGE) },
}

/** Code between backticks shows as a chip. */
export const UserMessageWithCode: Story = {
  args: {
    message: buildUserMessage("What does `plan.seats` hold, and can I set `renews` myself?"),
  },
}

/**
 * A message that quotes passages of the reply before it: the passages are chips that jump to
 * the reply, where they stay highlighted with their number.
 */
export const UserMessageQuotingTheReply: Story = {
  args: { message: buildUserMessage(quotingMessage(storyId(100))) },
  parameters: stage({ before: [buildReply(SHORT_REPLY)] }),
}

/** A message that ticks tasks of the reply before it: the ticks are listed under its text. */
export const UserMessageTickingTasks: Story = {
  args: { message: buildUserMessage(tickingMessage(storyId(100))) },
  parameters: stage({ before: [buildReply(TASKS_REPLY)] }),
}

/** A reply of the agent, which `AssistantMessageView` draws: see its own stories. */
export const Reply: Story = {
  args: { message: buildReply(SHORT_REPLY) },
}

/** A reply only read, as a reviewer reads a tester's session: no feedback, no tick. */
export const ReadOnlyReply: Story = {
  args: { message: buildReply(TASKS_REPLY), isReadOnly: true },
}

/** The questions the last reply suggests, which a click sends. */
export const ReplyWithFollowUpQuestions: Story = {
  args: {
    message: buildReply(SHORT_REPLY),
    followUpQuestions: ["How do I cancel my plan?", "Can I change my plan later?"],
  },
}
