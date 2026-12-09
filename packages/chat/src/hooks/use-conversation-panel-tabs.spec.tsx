import { SidebarProvider } from "@bayes-platform/app-ui/components/sidebar"
import { SidePanelHost } from "@bayes-platform/app-ui/compositions/SidePanelHost"
import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { FormsButton } from "../components/FormsButton"
import { FormsPanel } from "../components/FormsPanel"
import { ResourcePanel } from "../components/ResourcePanel"
import type { OpenedResource } from "../resource-media"
import { buildForm } from "../stories/story-data"
import { renderWithI18n } from "../test/render-with-i18n"
import { FORMS_TAB_ID, resourceTabId, useConversationPanel } from "./use-conversation-panel"

const CHART: OpenedResource = {
  kind: "image",
  title: "Plan comparison chart",
  description: null,
  url: "https://example.org/chart.png",
}
const BANNER: OpenedResource = {
  kind: "image",
  title: "Pricing banner",
  description: null,
  url: "https://example.org/banner.png",
}
const FORMS = [buildForm()]

/** The chat's panels as `ConversationView` wires them: a button per resource, then the panels. */
function Chat() {
  const panel = useConversationPanel(false)
  return (
    <main>
      <button type="button" onClick={() => panel.openResource(CHART)}>
        Open the chart (first reply)
      </button>
      <button type="button" onClick={() => panel.openResource(BANNER)}>
        Open the banner
      </button>
      <button type="button" onClick={() => panel.openResource(CHART)}>
        Open the chart (second reply)
      </button>
      <FormsButton forms={FORMS} isOpen={panel.isFormsOpen} onToggle={panel.toggleForms} />
      {panel.isFormsOpen ? (
        <FormsPanel id={FORMS_TAB_ID} forms={FORMS} onClose={panel.closeForms} />
      ) : null}
      {panel.openedResources.map((resource) => (
        <ResourcePanel
          key={resource.url}
          id={resourceTabId(resource.url)}
          resource={resource}
          onClose={() => panel.closeResource(resource.url)}
        />
      ))}
    </main>
  )
}

function renderChatWithHost() {
  // Safe: the panel reads only `matches` and the change listeners of the list.
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: true,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  return renderWithI18n(
    <SidePanelHostProvider>
      <SidebarProvider>
        <Chat />
        <SidePanelHost />
      </SidebarProvider>
    </SidePanelHostProvider>,
  )
}

const FORMS_TAB = "What the agent noted"
const formsButton = () => screen.getByRole("button", { name: "Form in progress" })

afterEach(() => {
  vi.restoreAllMocks()
})

describe("the chat's panels as tabs", () => {
  it("opens the same resource once, from two replies that point to it, and brings its tab forward", async () => {
    renderChatWithHost()

    await userEvent.click(screen.getByRole("button", { name: "Open the chart (first reply)" }))
    await userEvent.click(screen.getByRole("button", { name: "Open the banner" }))
    expect(screen.getByRole("tab", { name: BANNER.title })).toHaveAttribute("aria-selected", "true")

    await userEvent.click(screen.getByRole("button", { name: "Open the chart (second reply)" }))

    expect(screen.getAllByRole("tab", { name: CHART.title })).toHaveLength(1)
    expect(screen.getAllByRole("tab")).toHaveLength(2)
    expect(screen.getByRole("tab", { name: CHART.title })).toHaveAttribute("aria-selected", "true")
  })

  it("brings the forms forward from their button when another tab is in front, and closes them when they are", async () => {
    renderChatWithHost()

    await userEvent.click(formsButton())
    await userEvent.click(screen.getByRole("button", { name: "Open the chart (first reply)" }))
    expect(screen.getByRole("tab", { name: CHART.title })).toHaveAttribute("aria-selected", "true")

    await userEvent.click(formsButton())
    expect(screen.getByRole("tab", { name: FORMS_TAB })).toHaveAttribute("aria-selected", "true")
    expect(formsButton()).toHaveAttribute("aria-pressed", "true")

    await userEvent.click(formsButton())
    expect(screen.queryByRole("tab", { name: FORMS_TAB })).not.toBeInTheDocument()
    expect(formsButton()).toHaveAttribute("aria-pressed", "false")
    expect(screen.getByRole("tab", { name: CHART.title })).toBeInTheDocument()
  })
})
