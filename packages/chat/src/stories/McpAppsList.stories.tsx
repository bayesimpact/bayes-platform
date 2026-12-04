import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { McpAppsList } from "../components/McpAppsList"
import { pricingApp, releaseNotesApp } from "./mcp-app-samples"
import { releaseNotesAppHtml } from "./story-data"

/**
 * The MCP App cards of a reply, in the order of its tool calls: a card for an app whose HTML came,
 * a placeholder while the HTML is on its way, and nothing for an app with no HTML or one that
 * failed (the reply then shows the tool's text, which `AssistantMessageView` does).
 */
const meta = {
  title: "Chat/Reply/McpAppsList",
  component: McpAppsList,
  args: {
    apps: [releaseNotesApp()],
    appsHtml: { htmls: [releaseNotesAppHtml], isPending: false },
    failedAppIds: [],
    onAppMessage: fn(),
    onAppFailed: fn(),
  },
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof McpAppsList>

export default meta
type Story = StoryObj<typeof meta>

/** One app, whose HTML came: its card. */
export const OneApp: Story = {}

/** Two calls of the same app in one reply: two cards, in their order. */
export const TwoApps: Story = {
  args: { apps: [releaseNotesApp("call-first"), releaseNotesApp("call-second")] },
}

/** The HTML of the apps is still on its way: a placeholder for each one. */
export const HtmlPending: Story = {
  args: {
    apps: [releaseNotesApp(), pricingApp()],
    appsHtml: { htmls: [], isPending: true },
  },
}

/** The API sent the HTML of the first app only: the second one shows nothing. */
export const OneHtmlMissing: Story = {
  args: { apps: [releaseNotesApp(), pricingApp()] },
}

/** The API sent no HTML at all: nothing shows, so this story is empty. */
export const NoHtml: Story = {
  args: { appsHtml: { htmls: [], isPending: false } },
}

/** The app failed before: its card is gone, so this story is empty. */
export const AppFailed: Story = {
  args: { failedAppIds: [releaseNotesApp().toolCallId] },
}
