import { composeStories, setProjectAnnotations } from "@storybook/react-vite"
import { act, render, screen, waitFor, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import previewAnnotations from "../../.storybook/preview"
import * as sidePanelStories from "./SidePanel.stories"

setProjectAnnotations(previewAnnotations)

const stories = composeStories(sidePanelStories)

/** The row of the panel's own tabs: the first of the page, before the tabs of the settings. */
const panelTabs = () => within(screen.getAllByRole("tablist")[0] as HTMLElement).getAllByRole("tab")

/** The names of the tabs the panel shows, in order. */
const tabNames = () => panelTabs().map((tab) => tab.textContent?.trim())

/** The tab in front. */
const selectedTab = () =>
  panelTabs()
    .find((tab) => tab.getAttribute("aria-selected") === "true")
    ?.textContent?.trim()

/** Each story, its tabs by name and the one in front: every story is listed. */
const TABS = {
  SettingsOpen: { tabs: ["Agent Settings"], selected: "Agent Settings" },
  VideoAndSettings: {
    tabs: ["Agent Settings", "How to change your plan"],
    selected: "Agent Settings",
  },
  ManyTabs: {
    tabs: [
      "Agent Settings",
      "What the agent remembers",
      "How to change your plan",
      "Pricing page",
      "Plan comparison chart",
    ],
    selected: "Plan comparison chart",
  },
  OpenMenu: { tabs: ["Agent Settings"], selected: "Agent Settings" },
  OnAPhone: { tabs: ["Agent Settings"], selected: "Agent Settings" },
  InFrench: { tabs: ["Paramètres de l'agent"], selected: "Paramètres de l'agent" },
} satisfies Record<keyof typeof stories, unknown>

describe("the stories of the side panel", () => {
  it.each(Object.entries(TABS))("%s shows its tabs", async (name, { tabs, selected }) => {
    // The key is one of the stories: the map above lists them all.
    const Story = stories[name as keyof typeof stories]
    await Story.load()
    const { container } = render(<Story />)
    await screen.findByRole("tab", { name: tabs[0] })
    await act(() => Story.play?.({ canvasElement: container }))

    await waitFor(() => expect(tabNames()).toEqual(tabs))
    expect(selectedTab()).toBe(selected)
  })

  it("OpenMenu lists the page's openers, the settings greyed out", async () => {
    await stories.OpenMenu.load()
    const { container } = render(<stories.OpenMenu />)
    await screen.findByRole("tab", { name: "Agent Settings" })
    await act(() => stories.OpenMenu.play?.({ canvasElement: container }))

    expect(await screen.findByRole("menuitem", { name: /^Agent Settings/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
    expect(screen.getByRole("menuitem", { name: /^Memory/ })).not.toHaveAttribute(
      "aria-disabled",
      "true",
    )
  })
})
