import { composeStories, setProjectAnnotations } from "@storybook/react-vite"
import { act, render, screen, waitFor, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import previewAnnotations from "../../.storybook/preview"
import * as settingsStories from "./AgentSettings.stories"

setProjectAnnotations(previewAnnotations)

const {
  UnsavedChanges,
  PanelLoading,
  PanelFailure,
  TabFailure,
  EmbedFailure,
  Embed,
  EmbedApiMode,
  OldEditorLink,
  Categories,
  Rename,
  ...stories
} = composeStories(settingsStories)

/** Each story, the tab it opens and something that tab shows: every story is listed. */
const TABS = {
  General: { tab: "General", shows: () => screen.findByRole("textbox", { name: "Instructions" }) },
  Model: {
    tab: "Model",
    shows: () => screen.findByRole("button", { name: "Embedding model: embedding-small" }),
  },
  Sources: { tab: "Sources", shows: () => screen.findByRole("button", { name: "Add library" }) },
  Tools: { tab: "Tools", shows: () => screen.findByRole("tab", { name: "Advanced mode" }) },
  McpServers: { tab: "MCP Servers", shows: () => screen.findByText("Ticket tracker") },
  SubAgents: { tab: "Orchestration", shows: () => screen.findByRole("button", { name: "Save" }) },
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

    // A panel its URL opens shows its skeleton first: the panel is read again until its tab shows.
    await waitFor(() =>
      expect(
        within(screen.getByRole("complementary", { name: "Agent Settings" })).getByRole("tab", {
          name: tab,
        }),
      ).toHaveAttribute("aria-selected", "true"),
    )
    expect(await shows()).toBeInTheDocument()
  })

  it("UnsavedChanges asks before the panel closes on a change that is not saved", async () => {
    await UnsavedChanges.load()
    const { container } = render(<UnsavedChanges />)
    await screen.findByRole("button", { name: "Settings" })
    await act(() => UnsavedChanges.play?.({ canvasElement: container }))

    const question = await screen.findByRole("alertdialog", { name: "Unsaved changes" })
    expect(within(question).getByRole("button", { name: "Discard" })).toBeInTheDocument()
  })

  it("PanelLoading shows the panel's skeleton", async () => {
    await PanelLoading.load()
    const { container } = render(<PanelLoading />)
    await screen.findByRole("button", { name: "Settings" })
    await act(() => PanelLoading.play?.({ canvasElement: container }))

    const panel = await screen.findByRole("complementary", { name: "Agent Settings" })
    expect(panel.querySelector('[aria-busy="true"]')).toBeInTheDocument()
  })

  it("PanelFailure says the settings could not load, with a retry", async () => {
    await PanelFailure.load()
    const { container } = render(<PanelFailure />)
    await screen.findByRole("button", { name: "Settings" })
    await act(() => PanelFailure.play?.({ canvasElement: container }))

    const panel = await screen.findByRole("complementary", { name: "Agent Settings" })
    expect(
      await within(panel).findByText("The settings of this agent could not load."),
    ).toBeInTheDocument()
    expect(within(panel).getByRole("button", { name: "Try again" })).toBeInTheDocument()
  })

  it("TabFailure says the tab's list could not load, with a retry", async () => {
    await TabFailure.load()
    const { container } = render(<TabFailure />)
    await screen.findByRole("button", { name: "Settings" })
    await act(() => TabFailure.play?.({ canvasElement: container }))

    expect(
      await screen.findByText("The sub-agents of this agent could not load."),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument()
  })

  it("EmbedFailure says the embedding could not load, with a retry", async () => {
    await EmbedFailure.load()
    const { container } = render(<EmbedFailure />)
    await act(() => EmbedFailure.play?.({ canvasElement: container }))

    const sheet = await screen.findByRole("dialog", { name: "Embed" })
    expect(
      await within(sheet).findByText("The embed settings of this agent could not load."),
    ).toBeInTheDocument()
    expect(within(sheet).getByRole("button", { name: "Try again" })).toBeInTheDocument()
  })

  it.each([
    ["Embed", Embed, () => screen.findByRole("textbox", { name: "Script tag" })],
    ["EmbedApiMode", EmbedApiMode, () => screen.findByRole("textbox", { name: "Base URL" })],
    ["OldEditorLink", OldEditorLink, () => screen.findByRole("switch", { name: "Enable embed" })],
  ])("%s opens the Embed sheet", async (_name, Story, shows) => {
    await Story.load()
    const { container } = render(<Story />)
    // A sheet the URL opens hides the page behind it from the start.
    await screen.findByRole("button", { name: "Settings", hidden: true })
    await act(() => Story.play?.({ canvasElement: container }))

    expect(await screen.findByRole("dialog", { name: "Embed" })).toBeInTheDocument()
    expect(await shows()).toBeInTheDocument()
  })

  it("Categories opens the sheet of the agent's categories", async () => {
    await Categories.load()
    const { container } = render(<Categories />)
    await screen.findByRole("button", { name: "Settings" })
    await act(() => Categories.play?.({ canvasElement: container }))

    const sheet = await screen.findByRole("dialog", { name: "Conversation categories" })
    expect(await within(sheet).findByRole("checkbox", { name: "Support" })).toBeInTheDocument()
  })

  it("Rename opens the sheet of the agent's name", async () => {
    await Rename.load()
    const { container } = render(<Rename />)
    await screen.findByRole("button", { name: "Settings" })
    await act(() => Rename.play?.({ canvasElement: container }))

    const sheet = await screen.findByRole("dialog", { name: /^Rename / })
    expect(within(sheet).getByRole("textbox", { name: "Name" })).toBeInTheDocument()
  })
})
