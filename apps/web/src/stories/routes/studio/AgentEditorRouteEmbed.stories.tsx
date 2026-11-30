import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"
import { runtimeConfig } from "@/config/runtime-config"
import i18n from "@/i18n"
import { studioStoryArgs } from "@/stories/routes/studio/helpers"
import editorMeta, { ConversationAgent } from "./AgentEditorRoute.stories"

/**
 * The Embed section of the agent editor. The stories sit in a folder of their own under the
 * editor's stories, and reuse its route and its seeded conversation agent. The title is written
 * out: Storybook reads it from the source.
 */
const meta = {
  ...editorMeta,
  title: "routes/studio/project/agent/edit/embed",
} satisfies Meta<typeof editorMeta.args>

export default meta
type Story = StoryObj<typeof editorMeta>

/** Sets the help center URL of the deployment for one story, then puts the previous one back. */
function withHelpCenterUrl(helpCenterUrl: string | undefined) {
  return () => {
    const previous = runtimeConfig.helpCenterUrl
    runtimeConfig.helpCenterUrl = helpCenterUrl
    return () => {
      runtimeConfig.helpCenterUrl = previous
    }
  }
}

/**
 * Opens the Embed section from the editor's menu. The names come from the translations, so the
 * section opens in whatever language Storybook shows ("Intégration" in French).
 */
async function openEmbed(canvasElement: HTMLElement) {
  const canvas = within(canvasElement)
  const embedButton = await canvas.findByRole(
    "button",
    { name: i18n.t("agentSettings:tabs.embed") },
    { timeout: 10_000 },
  )
  await userEvent.click(embedButton)
  return canvas
}

/**
 * The Embed section with embedding on: activation, appearance, the widget snippet, the public
 * page and the public API. It shows beside the menu, like the other sections, with its own Save
 * that stays in view while the form scrolls. The deployment has a help center, so the widget
 * guide and the API reference are linked.
 */
export const Widget: Story = {
  args: {
    featureFlags: [...studioStoryArgs.featureFlags, "agent-orchestration", "agent-embed"],
  },
  decorators: ConversationAgent.decorators,
  beforeEach: withHelpCenterUrl("https://help.example.org"),
  play: async ({ canvasElement }) => {
    await openEmbed(canvasElement)
  },
}

/** The same section on a deployment without a help center: no links to the guide and the reference. */
export const WithoutHelpCenter: Story = {
  ...Widget,
  beforeEach: withHelpCenterUrl(undefined),
}
