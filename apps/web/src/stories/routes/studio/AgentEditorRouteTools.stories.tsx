import type { Meta, StoryObj } from "@storybook/react-vite"
import { openEditorSection } from "@/stories/routes/studio/agent-editor"
import editorMeta, { ConversationAgent } from "./AgentEditorRoute.stories"

/**
 * The Tools section of the agent editor. The stories sit in a folder of their own under the
 * editor's stories, and reuse its route and its seeded conversation agent. The title is written
 * out: Storybook reads it from the source.
 */
const meta = {
  ...editorMeta,
  title: "routes/studio/project/agent/edit/tools",
} satisfies Meta<typeof editorMeta.args>

export default meta
type Story = StoryObj<typeof editorMeta>

/** The Tools section with follow-up questions on: their maximum and the author's instructions. */
export const WithFollowUpQuestions: Story = {
  args: { withFollowUpQuestions: true },
  decorators: ConversationAgent.decorators,
  play: async ({ canvasElement }) => {
    await openEditorSection(canvasElement, "tools")
  },
}
