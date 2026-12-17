import { TOOL_NAMES } from "@bayes-platform/chat-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"
import { ToolSteps } from "../components/ToolSteps"

/**
 * The steps of a reply: "Thinking…" before anything comes, then each tool as the agent calls it,
 * the current one shimmering beside the Bayes Impact loader; once the reply is written, one line
 * that opens on the steps.
 */
const meta = {
  title: "Chat/Reply/ToolSteps",
  component: ToolSteps,
  args: { toolNames: [], isWriting: true, hasText: false },
} satisfies Meta<typeof ToolSteps>

export default meta
type Story = StoryObj<typeof meta>

/** Every tool the chat names, then one it does not know, which reads as a generic step. */
const EVERY_TOOL = [
  TOOL_NAMES.lookupKnowledgeBase,
  TOOL_NAMES.searchResources,
  TOOL_NAMES.smartSearch,
  TOOL_NAMES.surfaceResources,
  TOOL_NAMES.fillForm,
  TOOL_NAMES.consolidateForm,
  TOOL_NAMES.concludeHandoff,
  TOOL_NAMES.saveMemory,
  TOOL_NAMES.forgetMemory,
  "get_weather",
]

/** The reply has no text and no step yet: the agent shows as thinking. */
export const Thinking: Story = {}

/** The agent runs its first tool, which shimmers as the current step. */
export const FirstStepRunning: Story = {
  args: { toolNames: [TOOL_NAMES.lookupKnowledgeBase] },
}

/** Two steps are done and a third one runs. */
export const SeveralStepsRunning: Story = {
  args: {
    toolNames: [TOOL_NAMES.lookupKnowledgeBase, TOOL_NAMES.searchResources, TOOL_NAMES.fillForm],
  },
}

/** The text of the reply has started: every step shows as done. */
export const StepsDoneWhileWriting: Story = {
  args: {
    toolNames: [TOOL_NAMES.lookupKnowledgeBase, TOOL_NAMES.surfaceResources],
    hasText: true,
  },
}

/** A tool the chat does not know reads "Using a tool". */
export const UnknownToolRunning: Story = {
  args: { toolNames: ["get_weather"] },
}

/** The reply is written: one tool folds into "Used a tool". */
export const OneToolAfterTheReply: Story = {
  args: { toolNames: [TOOL_NAMES.lookupKnowledgeBase], isWriting: false, hasText: true },
}

/** The reply is written: the steps fold into "Used tools". */
export const SeveralToolsAfterTheReply: Story = {
  args: {
    toolNames: [TOOL_NAMES.lookupKnowledgeBase, TOOL_NAMES.surfaceResources],
    isWriting: false,
    hasText: true,
  },
}

/** The folded line, opened: every tool the chat names, and an unknown one last. */
export const EveryToolOpened: Story = {
  args: { toolNames: EVERY_TOOL, isWriting: false, hasText: true },
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByText("Used tools"))
  },
}

/**
 * The tools that say nothing as steps (the sources, the follow-up questions, the platform's own
 * metadata): the reply shows no steps at all, so this story is empty.
 */
export const HiddenToolsOnly: Story = {
  args: {
    toolNames: [
      TOOL_NAMES.sources,
      TOOL_NAMES.suggestFollowUpQuestions,
      TOOL_NAMES.recalculateConversationSessionMetadata,
    ],
    isWriting: false,
    hasText: true,
  },
}

/** A reply written with text and no tool: nothing shows above it, so this story is empty. */
export const NoStepsWhileWriting: Story = {
  args: { hasText: true },
}
