import { composeStories, setProjectAnnotations } from "@storybook/react-vite"
import { act, render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import previewAnnotations from "../../.storybook/preview"
import * as settingsStories from "./AgentSettings.stories"

setProjectAnnotations(previewAnnotations)

const stories = composeStories(settingsStories)

/** Each story, the tab it opens and something that tab shows: every story is listed. */
const TABS = {
  General: { tab: "General", shows: () => screen.findByRole("textbox", { name: "Name" }) },
  Model: {
    tab: "Model",
    shows: () => screen.findByRole("button", { name: "Embedding model: embedding-small" }),
  },
  Sources: { tab: "Sources", shows: () => screen.findByRole("button", { name: "Add library" }) },
  Tools: { tab: "Tools", shows: () => screen.findByRole("tab", { name: "Advanced mode" }) },
  McpServers: { tab: "MCP Servers", shows: () => screen.findByText("Ticket tracker") },
  SubAgents: { tab: "Orchestration", shows: () => screen.findByRole("button", { name: "Save" }) },
  Categories: {
    tab: "Conversation categories",
    shows: () => screen.findByRole("checkbox", { name: "Support" }),
  },
  Embed: { tab: "Embed", shows: () => screen.findByRole("switch", { name: "Enable embed" }) },
  ExtractionOutput: {
    tab: "Output",
    shows: () => screen.findByText("The fields the agent extracts from each document."),
  },
} satisfies Record<keyof typeof stories, unknown>

describe("the stories of an agent's settings", () => {
  it.each(Object.entries(TABS))("%s opens its tab", async (name, { tab, shows }) => {
    // The key is one of the stories: the map above lists them all.
    const Story = stories[name as keyof typeof stories]
    await Story.load()
    const { container } = render(<Story />)
    await screen.findByRole("button", { name: "Settings" })
    await act(() => Story.play?.({ canvasElement: container }))

    const panel = await screen.findByRole("complementary", { name: "Agent Settings" })
    expect(within(panel).getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true")
    expect(await shows()).toBeInTheDocument()
  })
})
