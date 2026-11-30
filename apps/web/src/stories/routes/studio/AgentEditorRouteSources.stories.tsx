import type { Meta, StoryObj } from "@storybook/react-vite"
import { openEditorSection } from "@/stories/routes/studio/agent-editor"
import { studioStoryArgs } from "@/stories/routes/studio/helpers"
import editorMeta, { ConversationAgent } from "./AgentEditorRoute.stories"

/**
 * The Sources section of the agent editor. The stories sit in a folder of their own under the
 * editor's stories, and reuse its route and its seeded conversation agent. The title is written
 * out: Storybook reads it from the source.
 */
const meta = {
  ...editorMeta,
  title: "routes/studio/project/agent/edit/sources",
} satisfies Meta<typeof editorMeta.args>

export default meta
type Story = StoryObj<typeof editorMeta>

/**
 * The documents the agent searches (here by tag), with the embedding model it searches with and
 * a link to change it, then its resource libraries.
 */
export const Default: Story = {
  args: {
    featureFlags: [...studioStoryArgs.featureFlags, "agent-orchestration", "embedding-models"],
    withEmbeddingModels: true,
    withSources: true,
  },
  decorators: ConversationAgent.decorators,
  play: async ({ canvasElement }) => {
    await openEditorSection(canvasElement, "sources")
  },
}
