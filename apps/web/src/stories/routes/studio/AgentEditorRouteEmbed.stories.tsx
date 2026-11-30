import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"
import { runtimeConfig } from "@/config/runtime-config"
import i18n from "@/i18n"
import { studioStoryArgs } from "@/stories/routes/studio/helpers"
import editorMeta, { ConversationAgent } from "./AgentEditorRoute.stories"

/**
 * The Embed section of the agent editor, one story per state of an integration. They sit in a
 * folder of their own under the editor's stories, and reuse its route, its seeded conversation
 * agent and its `embedConfig` arg. The title is written out: Storybook reads it from the source.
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
 * The Embed section as a new integration shows it: the widget mode with its script tag, no
 * allowed site (any site can show the widget), the public page off, then the appearance. It
 * shows beside the menu, like the other sections, with its own Save that stays in view while
 * the form scrolls. The deployment has a help center, so the widget guide is linked.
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

/** The widget on known sites: the list is filled, so only those sites can show it. */
export const WidgetOnAllowedSites: Story = {
  ...Widget,
  args: {
    ...Widget.args,
    embedConfig: {
      allowedOrigins: ["https://www.example.org", "https://app.example.org"],
    },
  },
}

/**
 * A link or a QR code with no host site: the public page is on, with its link and the warning
 * that the link gives access.
 */
export const PublicPage: Story = {
  ...Widget,
  args: { ...Widget.args, embedConfig: { isPublicPageEnabled: true } },
}

/**
 * A chat the partner builds: the API mode shows the base URL and the API reference, the list
 * filters the pages that call the API, and neither the public page nor the appearance shows.
 */
export const Api: Story = {
  ...Widget,
  args: {
    ...Widget.args,
    embedConfig: { integrationMode: "api", allowedOrigins: ["https://www.example.org"] },
  },
}

/** The API mode for a mobile app or a server: the list stays empty, any page can call the API. */
export const ApiWithoutAllowedSites: Story = {
  ...Widget,
  args: { ...Widget.args, embedConfig: { integrationMode: "api" } },
}

/**
 * A save with entries that are not a site address (no scheme, a path): nothing is saved, and
 * the message under the list names them.
 */
export const InvalidAllowedSites: Story = {
  ...Widget,
  play: async ({ canvasElement }) => {
    const canvas = await openEmbed(canvasElement)
    const save = { name: i18n.t("actions:save") }
    const list = await canvas.findByRole("textbox", {
      name: i18n.t("agentSettings:embed.allowedOriginsLabel"),
    })
    await userEvent.type(list, "www.example.org\nhttps://app.example.org/chat")
    await userEvent.click(canvas.getByRole("button", save))
    // A save of live settings asks first: the dialog is outside the canvas.
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog")
    await userEvent.click(within(dialog).getByRole("button", save))
  },
}

/**
 * The integration is off: only the switch shows. The settings of the integration it had (a
 * filled list, the public page) are kept, and come back when it is turned on again.
 */
export const Disabled: Story = {
  ...Widget,
  args: {
    ...Widget.args,
    embedConfig: {
      isEnabled: false,
      allowedOrigins: ["https://www.example.org"],
      isPublicPageEnabled: true,
    },
  },
}

/** The same section on a deployment without a help center: no links to the guide and the reference. */
export const WithoutHelpCenter: Story = {
  ...Widget,
  beforeEach: withHelpCenterUrl(undefined),
}
