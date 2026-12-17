import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { McpAppCard } from "../components/McpAppCard"
import { IMAGE_DOMAIN, RELEASE_NOTES_WITH_IMAGE_HTML, releaseNotesApp } from "./mcp-app-samples"
import { BROKEN_APP_HTML, MCP_SERVER_ID, RELEASE_NOTES_APP_HTML } from "./story-data"

/**
 * The interactive card of an MCP App, in a sandboxed frame: a placeholder covers it until the app
 * is ready. Its button proposes a message (`onMessage`, in the Actions panel). An app that never
 * gets ready calls `onStatusChange` with `failed` and the card goes away.
 */
const meta = {
  title: "Chat/Reply/McpAppCard",
  component: McpAppCard,
  args: {
    app: releaseNotesApp(),
    html: RELEASE_NOTES_APP_HTML,
    mcpServerId: MCP_SERVER_ID,
    onMessage: fn(),
    onStatusChange: fn(),
  },
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof McpAppCard>

export default meta
type Story = StoryObj<typeof meta>

/** The release notes app, ready: it lists the tool's result and proposes a question. */
export const Ready: Story = {}

/** An app that declares the domain of its image: its policy lets the image load. */
export const WithDeclaredDomains: Story = {
  args: {
    html: RELEASE_NOTES_WITH_IMAGE_HTML,
    csp: { resourceDomains: [IMAGE_DOMAIN] },
  },
}

/** The same app without the domain declared: the strictest policy blocks its image. */
export const WithoutDeclaredDomains: Story = {
  args: { html: RELEASE_NOTES_WITH_IMAGE_HTML },
}

/**
 * HTML that never starts the app: the placeholder shows, then, after 15 seconds, the card calls
 * `onStatusChange` with `failed` and renders nothing.
 */
export const NeverReady: Story = {
  args: { html: BROKEN_APP_HTML },
}
