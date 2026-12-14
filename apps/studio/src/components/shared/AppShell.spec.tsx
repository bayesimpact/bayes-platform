import { HeaderActions } from "@bayes-platform/app-ui/compositions/HeaderActions"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import { SidebarFoldContext } from "@bayes-platform/app-ui/compositions/sidebar-fold-context"
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { type ReactNode, useContext } from "react"
import { describe, expect, it } from "vitest"
import { renderWithI18n } from "@/test/render-with-i18n"
import { AppShell } from "./AppShell"
import { HeaderBack } from "./HeaderBack"

/** The shell around a page, in a router of its own: the shell reads the router to close its sidebar. */
function renderShellAround(page: ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  })
  return renderWithI18n(
    <RouterContextProvider router={router}>
      <SidePanelHostProvider>
        <AppShell header="Logo" footer="User" title="Agent">
          {page}
        </AppShell>
      </SidePanelHostProvider>
    </RouterContextProvider>,
  )
}

/** What a side panel does when the page beside it has too little room. */
function MakeRoomButton() {
  const foldSidebar = useContext(SidebarFoldContext)
  return (
    <button type="button" onClick={() => foldSidebar?.()}>
      Make room
    </button>
  )
}

describe("AppShell", () => {
  it("puts a page's back link and its actions in the top bar", async () => {
    renderShellAround(
      <>
        <HeaderBack>
          <a href="/x">Back</a>
        </HeaderBack>
        <HeaderActions>
          <button type="button">Export</button>
        </HeaderActions>
      </>,
    )
    const bar = await screen.findByRole("banner")
    expect(within(bar).getByRole("link", { name: "Back" })).toBeVisible()
    expect(within(bar).getByRole("button", { name: "Export" })).toBeVisible()
  })

  it("keeps the width of a side panel under Studio's own key", async () => {
    renderShellAround(
      <SidePanel title="Details" onClose={() => {}}>
        Body
      </SidePanel>,
    )
    // Saved widths survive only while the shell gives the panel the same key.
    screen.getByRole("separator", { name: "Resize the panel" }).focus()
    await userEvent.keyboard("{ArrowLeft}")

    expect(window.localStorage.getItem("studio.sidePanelWidth")).not.toBeNull()
    expect(window.localStorage.getItem("sidePanelWidth")).toBeNull()
  })

  it("shows the side panel beside the bar, the whole height of the window", async () => {
    renderShellAround(
      <SidePanel title="Details" onClose={() => {}}>
        Body
      </SidePanel>,
    )

    const panel = await screen.findByRole("complementary")
    const bar = screen.getByRole("banner")
    expect(bar).not.toContainElement(panel)
    // The bar sits in the column of the page, which the panel stands beside.
    const column = bar.parentElement
    expect(column).not.toContainElement(panel)
    expect(panel.parentElement).toBe(column?.parentElement)
  })

  it("keeps the sidebar hidden or open as the person left it on this device", async () => {
    window.localStorage.setItem("studio.sidebarOpen", "false")
    const { unmount } = renderShellAround("Page")

    await userEvent.click(screen.getByRole("button", { name: "Show the sidebar" }))

    expect(window.localStorage.getItem("studio.sidebarOpen")).toBe("true")
    unmount()
    renderShellAround("Page")
    expect(screen.getByRole("button", { name: "Hide the sidebar" })).toBeInTheDocument()
  })

  it("folds the sidebar for a side panel that needs the room, for the visit alone", async () => {
    const { unmount } = renderShellAround(<MakeRoomButton />)

    await userEvent.click(screen.getByRole("button", { name: "Make room" }))
    expect(screen.getByRole("button", { name: "Show the sidebar" })).toBeInTheDocument()
    expect(window.localStorage.getItem("studio.sidebarOpen")).toBeNull()

    unmount()
    renderShellAround("Page")
    expect(screen.getByRole("button", { name: "Hide the sidebar" })).toBeInTheDocument()
  })

  it("folds the sidebar for a side panel, even while the pointer rests on it", async () => {
    const { container } = renderShellAround(<MakeRoomButton />)
    const sidebar = () => container.querySelector('[data-slot="sidebar-container"]')
    const openSidebar = sidebar()
    expect(openSidebar).not.toBeNull()
    if (!openSidebar) return
    await userEvent.hover(openSidebar)
    expect(openSidebar).toHaveAttribute("data-peek")

    // From the keyboard, so the pointer stays on the sidebar as it folds.
    screen.getByRole("button", { name: "Make room" }).focus()
    await userEvent.keyboard("{Enter}")

    expect(screen.getByRole("button", { name: "Show the sidebar" })).toBeInTheDocument()
    expect(sidebar()).not.toHaveAttribute("data-peek")
  })
})
