import type { Meta, StoryObj } from "@storybook/react-vite"
import { openEditorSection } from "@/stories/routes/studio/agent-editor"
import { studioStoryArgs } from "@/stories/routes/studio/helpers"
import editorMeta, { ConversationAgent } from "./AgentEditorRoute.stories"

/**
 * The Model section of the agent editor. The stories sit in a folder of their own under the
 * editor's stories, and reuse its route and its seeded conversation agent. The title is written
 * out: Storybook reads it from the source.
 */
const meta = {
  ...editorMeta,
  title: "routes/studio/project/agent/edit/model",
} satisfies Meta<typeof editorMeta.args>

export default meta
type Story = StoryObj<typeof editorMeta>

/**
 * The Model section with the priority tier on: flag on, Gemini 3.x model, option already on. The
 * picker shows the Priority badge on that model only, next to the temperature and reasoning fields.
 */
export const WithPriorityCalls: Story = {
  args: {
    featureFlags: [...studioStoryArgs.featureFlags, "agent-orchestration", "llm-priority-calls"],
    withPriorityCalls: true,
  },
  decorators: ConversationAgent.decorators,
  play: async ({ canvasElement }) => {
    await openEditorSection(canvasElement, "model")
  },
}

/**
 * The Model section with its two parts: answer generation, then document search, where bge-m3
 * finished embedding the project and the viewer can manage the project's models.
 */
export const WithEmbeddingModels: Story = {
  args: {
    featureFlags: [...studioStoryArgs.featureFlags, "agent-orchestration", "embedding-models"],
    withEmbeddingModels: true,
  },
  decorators: ConversationAgent.decorators,
  play: async ({ canvasElement }) => {
    await openEditorSection(canvasElement, "model")
  },
}

/**
 * The Model section on Gemma 4 26B, a model served on vLLM: a temperature and a thinking level
 * with two values, None and On, as Gemma 4 has no levels in between. Thinking is on here.
 */
export const WithGemmaThinking: Story = {
  args: {
    featureFlags: [...studioStoryArgs.featureFlags, "agent-orchestration", "gemma"],
    withGemmaThinking: true,
  },
  decorators: ConversationAgent.decorators,
  play: async ({ canvasElement }) => {
    await openEditorSection(canvasElement, "model")
  },
}
