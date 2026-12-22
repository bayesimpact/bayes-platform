import { StudioAgentSettingsRoutes, StudioAgentsRoutes } from "@bayes-platform/studio-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { delay } from "msw"
import { userEvent, within } from "storybook/test"
import {
  buildAgentSettingsWorld,
  buildDocumentTagFilterSettingsWorld,
  buildGreetingsByLanguageWorld,
} from "@/test/factories/studio-world.factory"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { studio } from "@/test/msw/story-api"
import { agentUrlOf } from "@/test/studio-urls"
import { studioMeta } from "./studio-meta"

/**
 * The settings of an agent, in the panel beside its playground, in a project with every feature
 * the settings follow: each story opens one tab. How the agent is embedded opens in a sheet of
 * its own, from the sidebar.
 */
const meta = {
  title: "Studio/Agent settings",
  ...studioMeta,
  // The agent's own page: the home of a person with several agents opens the command center.
  parameters: studio({
    world: buildAgentSettingsWorld,
    url: (world) => agentUrlOf(world, "Helpful Assistant"),
  }),
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** A story that opens the panel on one of its tabs. */
const tab = (tabName: string): Story["play"] =>
  async function openTab({ canvasElement }) {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Show the side panel" }))
    await userEvent.click(await canvas.findByRole("tab", { name: tabName }))
  }

/**
 * The agent's page with one of its sheets open by its URL, as its link in the sidebar opens it.
 * The sheet shows over the page, out of the story's root.
 */
const sheetUrl =
  (sheet: "categories" | "embed" | "rename") =>
  (world: Parameters<typeof agentUrlOf>[0]): string =>
    `${agentUrlOf(world, "Helpful Assistant")}?${sheet}=true`

/** The agent's name, which applies at once, its instructions and its greeting. */
export const Editor: Story = {
  parameters: studio({
    world: buildAgentSettingsWorld,
    url: (world) => `${agentUrlOf(world, "Helpful Assistant")}/edit`,
  }),
}

export const General: Story = { play: tab("General") }

/**
 * The General tab of an agent that greets in more page languages than its own greeting: one field
 * per language added, and the button that adds another.
 */
export const GreetingsByLanguage: Story = {
  parameters: studio({
    world: buildGreetingsByLanguageWorld,
    url: (world) => agentUrlOf(world, "Helpful Assistant"),
  }),
  play: tab("General"),
}

/** The model, its options, and the embedding model the agent searches documents with. */
export const Model: Story = { play: tab("Model") }

/** The documents the agent searches and the resource libraries it points to. */
export const Sources: Story = { play: tab("Sources") }

/** The Sources tab of an agent that lets each conversation pick one of its document tags. */
export const SourcesWithConversationScope: Story = {
  parameters: studio({
    world: buildDocumentTagFilterSettingsWorld,
    url: (world) => agentUrlOf(world, "Helpful Assistant"),
  }),
  play: tab("Sources"),
}

/** The form the agent fills, in its two sub-tabs, its follow-up questions and its memory. */
export const Tools: Story = { play: tab("Tools") }

/** The MCP servers of the project, each on or off for the agent, at once. */
export const McpServers: Story = { play: tab("MCP Servers") }

/** The agents of the project this one calls, saved when the person saves. */
export const SubAgents: Story = { play: tab("Orchestration") }

/**
 * The categories the agent sorts its conversations in, in their sheet over the page: one in use
 * cannot be taken away.
 */
export const Categories: Story = {
  parameters: studio({ world: buildAgentSettingsWorld, url: sheetUrl("categories") }),
}

/** The agent's name, in its sheet over the page: a new name applies at once. */
export const Rename: Story = {
  parameters: studio({ world: buildAgentSettingsWorld, url: sheetUrl("rename") }),
}

/** How the agent is embedded outside the platform, with the widget, and what to copy to embed it. */
export const Embed: Story = {
  parameters: studio({ world: buildAgentSettingsWorld, url: sheetUrl("embed") }),
}

/** The agent on its public API: the base URL to call, and the sites whose pages may call it. */
export const EmbedApiMode: Story = {
  parameters: studio({ world: buildAgentSettingsWorld, url: sheetUrl("embed") }),
  play: async function pickApiMode(context) {
    const page = within(context.canvasElement.ownerDocument.body)
    await userEvent.click(await page.findByRole("radio", { name: /^API/ }))
  },
}

/** An extraction agent: the fields it returns, in place of the conversation's tabs. */
export const ExtractionOutput: Story = {
  parameters: studio({
    world: buildAgentSettingsWorld,
    url: (world) => agentUrlOf(world, "Document Reader"),
  }),
  play: tab("Output"),
}

/**
 * A sub-agent added and not saved, then the panel closed: it asks before the change is lost.
 * Cancel keeps the panel as it is, with the sub-agent in its tab.
 */
export const UnsavedChanges: Story = {
  play: async function closeWithUnsavedChanges(context) {
    const canvas = within(context.canvasElement)
    await tab("Orchestration")?.(context)
    await userEvent.click(await canvas.findByRole("button", { name: "Add Plan Advisor" }))
    // Beside the page, a click of the panel's options button closes it; over the page, a plain
    // button does.
    await userEvent.click(
      await canvas.findByRole("button", { name: /^(Panel options|Close the panel)$/ }),
    )
  },
}

/**
 * A link to the agent's editor in the Studio of apps/web, on its Embed section: the agent's
 * page opens with the Embed sheet over it.
 */
export const OldEditorLink: Story = {
  parameters: studio({
    world: buildAgentSettingsWorld,
    url: (world) => `${agentUrlOf(world, "Helpful Assistant")}/edit?tab=embed`,
  }),
}

/** A story that opens the panel, on its first tab. */
const openPanel: Story["play"] = async function openPanel({ canvasElement }) {
  await userEvent.click(
    await within(canvasElement).findByRole("button", { name: "Show the side panel" }),
  )
}

/** The panel while the agent's versions are on their way: its skeleton, beside the playground. */
export const PanelLoading: Story = {
  parameters: studio({
    world: buildAgentSettingsWorld,
    url: (world) => agentUrlOf(world, "Helpful Assistant"),
    handlers: () => [
      mockRoute(StudioAgentsRoutes.getVersions, async () => {
        await delay("infinite")
        return []
      }),
    ],
  }),
  play: openPanel,
}

/** The panel when the agent's versions could not load: it says so, with a retry. */
export const PanelFailure: Story = {
  parameters: studio({
    world: buildAgentSettingsWorld,
    url: (world) => agentUrlOf(world, "Helpful Assistant"),
    handlers: () => [mockRoute(StudioAgentsRoutes.getVersions, () => apiError(503))],
  }),
  play: openPanel,
}

/** A tab whose own data could not load, the sub-agents of the agent: it says so, with a retry. */
export const TabFailure: Story = {
  parameters: studio({
    world: buildAgentSettingsWorld,
    url: (world) => agentUrlOf(world, "Helpful Assistant"),
    handlers: () => [mockRoute(StudioAgentSettingsRoutes.getSubAgents, () => apiError(503))],
  }),
  play: tab("Orchestration"),
}

/** The Embed sheet when the agent's embedding could not load: it says so, with a retry. */
export const EmbedFailure: Story = {
  parameters: studio({
    world: buildAgentSettingsWorld,
    url: sheetUrl("embed"),
    handlers: () => [mockRoute(StudioAgentSettingsRoutes.getEmbedConfig, () => apiError(503))],
  }),
}
