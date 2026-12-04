import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import { SidebarFoldContext } from "@bayes-platform/app-ui/compositions/sidebar-fold-context"
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { type ReactNode, useContext } from "react"
import { describe, expect, it } from "vitest"
import { renderWithI18n } from "@/test/render-with-i18n"
import { DeskShell } from "./DeskShell"

/** The shell around a page, in a router of its own: the shell reads the router to close its sidebar. */
function renderShellAround(page: ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  })
  return renderWithI18n(
    <RouterContextProvider router={router}>
      <DeskShell header="Logo" footer="User" title="Agent">
        {page}
      </DeskShell>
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

describe("DeskShell", () => {
  it("keeps the width of a side panel under the Desk's own key", async () => {
    renderShellAround(
      <SidePanel title="Details" onClose={() => {}}>
        Body
      </SidePanel>,
    )
    // Saved widths survive only while the shell gives the panel the same key.
    screen.getByRole("separator", { name: "Resize the panel" }).focus()
    await userEvent.keyboard("{ArrowLeft}")

    expect(window.localStorage.getItem("desk.sidePanelWidth")).not.toBeNull()
    expect(window.localStorage.getItem("sidePanelWidth")).toBeNull()
  })

  it("keeps the sidebar hidden or open as the person left it on this device", async () => {
    window.localStorage.setItem("desk.sidebarOpen", "false")
    const { unmount } = renderShellAround("Page")
    const toggle = screen.getByRole("button", { name: "Show the sidebar" })

    await userEvent.click(toggle)

    expect(window.localStorage.getItem("desk.sidebarOpen")).toBe("true")
    unmount()
    renderShellAround("Page")
    expect(screen.getByRole("button", { name: "Hide the sidebar" })).toBeInTheDocument()
  })

  it("folds the sidebar for a side panel that needs the room, for the visit alone", async () => {
    const { unmount } = renderShellAround(<MakeRoomButton />)

    await userEvent.click(screen.getByRole("button", { name: "Make room" }))
    expect(screen.getByRole("button", { name: "Show the sidebar" })).toBeInTheDocument()
    expect(window.localStorage.getItem("desk.sidebarOpen")).toBeNull()

    unmount()
    renderShellAround("Page")
    expect(screen.getByRole("button", { name: "Hide the sidebar" })).toBeInTheDocument()
  })
})
