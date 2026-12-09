import { SidebarProvider } from "@bayes-platform/app-ui/components/sidebar"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import { SidePanelHost } from "@bayes-platform/app-ui/compositions/SidePanelHost"
import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import { SidePanelHostToggle } from "@bayes-platform/app-ui/compositions/SidePanelHostToggle"
import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { renderWithI18n } from "@/test/render-with-i18n"
import { useDefaultPanel } from "./use-default-panel"

const STORAGE_KEY = "eval.testPanelOpen"
const TITLE = "Agent and judge"

/** A window with room for the panel beside the page, or without. */
function mockRoom(hasRoom: boolean) {
  // Safe: the hooks and the panel read only `matches` and the change listeners of the list.
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: hasRoom,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

/** Another thing the page can open, listed before its default panel, which opens nothing. */
function OtherOpener() {
  useSidePanelOpener({ id: "other", title: "Other", open: () => {} })
  return null
}

/** A page whose default panel is what a run used, as a run's page has it. */
function PageWithDefaultPanel() {
  const panel = useDefaultPanel({
    id: "run-settings",
    storageKey: STORAGE_KEY,
    title: TITLE,
    icon: null,
  })
  return panel.isOpen ? (
    <SidePanel id={panel.id} title={TITLE} onClose={panel.close} takesFocus={panel.takesFocus}>
      <p>What the run used</p>
    </SidePanel>
  ) : null
}

/** The app's shell: the bar's button, the page, then the host of its panels, beside it. */
function renderShell() {
  return renderWithI18n(
    <SidePanelHostProvider>
      <SidebarProvider>
        <header>
          <SidePanelHostToggle />
        </header>
        <OtherOpener />
        <PageWithDefaultPanel />
        <SidePanelHost />
      </SidebarProvider>
    </SidePanelHostProvider>,
  )
}

afterEach(() => vi.restoreAllMocks())

describe("useDefaultPanel", () => {
  it("opens the panel from the bar's button, before the page's other openers, and stores the choice", async () => {
    mockRoom(false)
    renderShell()

    // A narrow window and no choice yet: the panel waits for the person.
    const button = await screen.findByRole("button", { name: "Show the side panel" })
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()

    await userEvent.click(button)

    expect(await screen.findByRole("complementary", { name: TITLE })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: TITLE })).toHaveAttribute("aria-selected", "true")
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("true")
  })

  it("stores the choice when the person closes its tab", async () => {
    mockRoom(false)
    window.localStorage.setItem(STORAGE_KEY, "true")
    renderShell()

    // The panel left open shows again, on a narrow window too.
    expect(await screen.findByRole("complementary", { name: TITLE })).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: `Close the tab ${TITLE}` }))

    await waitFor(() => expect(screen.queryByRole("complementary")).not.toBeInTheDocument())
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("false")
  })

  it("shows by itself where the window has room, and stores nothing", async () => {
    mockRoom(true)
    renderShell()

    expect(await screen.findByRole("complementary", { name: TITLE })).toBeInTheDocument()
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it("stays closed on a wide window once the person closed it", async () => {
    mockRoom(true)
    window.localStorage.setItem(STORAGE_KEY, "false")
    renderShell()

    expect(await screen.findByRole("button", { name: "Show the side panel" })).toBeInTheDocument()
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
  })
})
