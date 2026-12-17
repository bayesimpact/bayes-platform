import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { McpAppsList } from "../components/McpAppsList"
import { pricingApp, releaseNotesApp } from "./mcp-app-samples"
import { releaseNotesAppHtml } from "./story-data"

/**
 * The MCP App cards of a reply, in the order of its tool calls: a card for an app whose HTML came,
 * a placeholder while the HTML is on its way, nothing for an app with no HTML, and a notice for
 * one that could not render (the reply then shows the tool's text, which `AssistantMessageView`
 * does).
 */
const meta = {
  title: "Chat/Reply/McpAppsList",
  component: McpAppsList,
  args: {
    apps: [releaseNotesApp()],
    appsHtml: { htmls: [releaseNotesAppHtml], isPending: false },
    unavailableApps: new Map(),
    onAppMessage: fn(),
    onAppStatusChange: fn(),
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

/** The app failed before: a notice stands where its card was. */
export const AppFailed: Story = {
  args: { unavailableApps: new Map([[releaseNotesApp().toolCallId, { status: "failed" }]]) },
}

/**
 * The sandbox page of the app did not load: the notice opens on the address the card loads from,
 * for the person to pass on.
 */
export const SandboxNotLoaded: Story = {
  args: {
    unavailableApps: new Map([
      [
        releaseNotesApp().toolCallId,
        { status: "failed", sandboxOrigin: "https://3f2a9c.usercontent.example" },
      ],
    ]),
  },
}

/**
 * The sandbox page did not load for an earlier card, so this one starts with little hope: the
 * notice shows at once, with no placeholder, and the card takes its place if the app gets ready,
 * which the parent learns through `onAppStatusChange`. Here the sandbox loads, and nothing
 * updates the story's args: the card shows under the notice the parent would then remove.
 */
export const Retrying: Story = {
  args: { unavailableApps: new Map([[releaseNotesApp().toolCallId, { status: "retrying" }]]) },
}
