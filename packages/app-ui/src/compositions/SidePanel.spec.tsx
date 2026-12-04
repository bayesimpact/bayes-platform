import { SidebarProvider, useSidebar } from "@bayes-platform/app-ui/components/sidebar"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import { SidePanelStorageKeyContext } from "@bayes-platform/app-ui/compositions/side-panel-storage-key-context"
import { SidebarFoldContext } from "@bayes-platform/app-ui/compositions/sidebar-fold-context"
import { act, fireEvent, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { type ReactNode, StrictMode, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { renderWithI18n } from "../test/render-with-i18n"

/** Says whether the app's sidebar is open, for the tests to read. */
function SidebarState() {
  const { open } = useSidebar()
  return <output aria-label="Sidebar">{open ? "open" : "folded"}</output>
}

type PanelOpenerProps = {
  children?: ReactNode
  takesFocus?: boolean
  initialPreset?: "third" | "half" | "full"
  onWidthChosen?: () => void
}

function PanelOpener({ children, takesFocus, initialPreset, onWidthChosen }: PanelOpenerProps) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    // The panel folds the app's sidebar when it leaves the page no room: it reads its state. The
    // provider is also the frame of the app, which the panel makes inert when it covers it.
    <SidebarProvider>
      <SidebarState />
      {children}
      {/* The page beside the panel, as a conversation or an extraction lays it out before it. */}
      <main>
        <button type="button" onClick={() => setIsOpen((current) => !current)}>
          Memory
        </button>
      </main>
      {isOpen ? (
        <SidePanel
          title="What the agent remembers"
          takesFocus={takesFocus}
          initialPreset={initialPreset}
          onWidthChosen={onWidthChosen}
          onClose={() => setIsOpen(false)}
        >
          <button type="button">Forget</button>
        </SidePanel>
      ) : null}
    </SidebarProvider>
  )
}

/** A laptop or a phone: whether the panel's breakpoint, and every other one, matches. */
function mockMatchMedia(matches: boolean) {
  // Safe: the panel reads only `matches` and the change listeners of the list.
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

/** Renders the page at that width, as happy-dom lays nothing out, and opens the panel beside it. */
async function openBeside(pageWidth: number) {
  mockMatchMedia(true)
  renderWithI18n(<PanelOpener />)
  Object.defineProperty(screen.getByRole("main"), "clientWidth", { value: pageWidth })
  await userEvent.click(screen.getByRole("button", { name: "Memory" }))
}

/** Widens the panel by a step from the keyboard, as the person may do with the pointer. */
async function widenPanel() {
  screen.getByRole("separator", { name: "Resize the panel" }).focus()
  await userEvent.keyboard("{ArrowLeft}")
}

const sidebarState = () => screen.getByRole("status", { name: "Sidebar" })

// A failed assertion must not leave the next test on a mocked breakpoint.
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("SidePanel", () => {
  it("takes the focus on its title, closes on Escape, and gives the focus back", async () => {
    // StrictMode runs the panel's effect twice, as the app does in development.
    renderWithI18n(
      <StrictMode>
        <PanelOpener />
      </StrictMode>,
    )
    const opener = screen.getByRole("button", { name: "Memory" })

    await userEvent.click(opener)
    expect(screen.getByRole("heading", { name: "What the agent remembers" })).toHaveFocus()

    await userEvent.tab()
    await userEvent.keyboard("{Escape}")
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it("leaves the focus where it is when it does not take it", async () => {
    mockMatchMedia(true)
    renderWithI18n(<PanelOpener takesFocus={false} />)
    const opener = screen.getByRole("button", { name: "Memory" })

    await userEvent.click(opener)
    expect(screen.getByRole("complementary")).toBeInTheDocument()
    expect(opener).toHaveFocus()
    expect(screen.getByRole("heading", { name: "What the agent remembers" })).not.toHaveFocus()
  })

  it("keeps its width under the key its shell gives", async () => {
    mockMatchMedia(true)
    renderWithI18n(
      <SidePanelStorageKeyContext value="app.sidePanelWidth">
        <PanelOpener />
      </SidePanelStorageKeyContext>,
    )
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))

    await widenPanel()
    expect(window.localStorage.getItem("app.sidePanelWidth")).not.toBeNull()
    expect(window.localStorage.getItem("sidePanelWidth")).toBeNull()
  })
})

describe("SidePanel below a laptop's width", () => {
  it("takes the focus over the page it covers, though the page showed it", async () => {
    mockMatchMedia(false)
    renderWithI18n(<PanelOpener takesFocus={false} />)

    await userEvent.click(screen.getByRole("button", { name: "Memory" }))
    expect(screen.getByRole("heading", { name: "What the agent remembers" })).toHaveFocus()
  })

  it("makes the page it covers inert, until it closes", async () => {
    // A phone: the panel's breakpoint does not match.
    mockMatchMedia(false)
    renderWithI18n(
      <PanelOpener>
        <header>
          <button type="button">Toggle the sidebar</button>
        </header>
      </PanelOpener>,
    )
    const toggle = screen.getByRole("button", { name: "Toggle the sidebar" })

    await userEvent.click(screen.getByRole("button", { name: "Memory" }))
    expect(toggle.closest("[inert]")).not.toBeNull()
    expect(screen.getByRole("button", { name: "Forget" }).closest("[inert]")).toBeNull()
    // Covering the page, the panel leaves the sidebar as it is, though the page measures nothing.
    expect(sidebarState()).toHaveTextContent("open")

    await userEvent.keyboard("{Escape}")
    expect(toggle.closest("[inert]")).toBeNull()
    expect(screen.getByRole("button", { name: "Memory" })).toHaveFocus()
  })
})

describe("SidePanel beside a page with little room", () => {
  it("folds the sidebar the way its shell gives, which may keep no trace of it", async () => {
    mockMatchMedia(true)
    const fold = vi.fn()
    renderWithI18n(
      <SidebarFoldContext value={fold}>
        <PanelOpener />
      </SidebarFoldContext>,
    )
    Object.defineProperty(screen.getByRole("main"), "clientWidth", { value: 300 })
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))

    expect(fold).toHaveBeenCalled()
    expect(sidebarState()).toHaveTextContent("open")
  })

  it("folds the sidebar when it opens beside a page with little room", async () => {
    await openBeside(300)
    expect(sidebarState()).toHaveTextContent("folded")
  })

  it("folds the sidebar once it is stretched so wide that the page has little room left", async () => {
    // happy-dom measures the panel at 0 px: a step reads as the whole width it reaches.
    await openBeside(600)
    expect(sidebarState()).toHaveTextContent("open")

    await widenPanel()
    expect(sidebarState()).toHaveTextContent("folded")
  })

  it("leaves the sidebar open while the page has room", async () => {
    await openBeside(900)
    await widenPanel()
    expect(sidebarState()).toHaveTextContent("open")
  })
})

describe("SidePanel's width menu", () => {
  /** Picks a width in the menu beside the close button. */
  async function pickWidth(name: string) {
    await userEvent.click(screen.getByRole("button", { name: "Panel width" }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name }))
  }

  it("gives the panel half of the window, and remembers that width", async () => {
    mockMatchMedia(true)
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1600)
    renderWithI18n(
      <SidePanelStorageKeyContext value="app.sidePanelWidth">
        <PanelOpener />
      </SidePanelStorageKeyContext>,
    )
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))

    await pickWidth("50%")

    expect(screen.getByRole("separator", { name: "Resize the panel" })).toHaveAttribute(
      "aria-valuenow",
      "800",
    )
    expect(window.localStorage.getItem("app.sidePanelWidth")).toBe("800")
  })

  it("gives the panel half of the room it shares with the page, beside the sidebar", async () => {
    mockMatchMedia(true)
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1600)
    // The panel's row, as happy-dom lays nothing out: the window without a sidebar of 256 pixels.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      return new DOMRect(0, 0, this.querySelector(":scope > aside") ? 1344 : 0, 0)
    })
    renderWithI18n(
      <SidePanelStorageKeyContext value="app.sidePanelWidth">
        <PanelOpener initialPreset="half" />
      </SidePanelStorageKeyContext>,
    )
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))

    expect(screen.getByRole("separator", { name: "Resize the panel" })).toHaveAttribute(
      "aria-valuenow",
      "672",
    )
    await pickWidth("33%")
    expect(screen.getByRole("separator", { name: "Resize the panel" })).toHaveAttribute(
      "aria-valuenow",
      "448",
    )
  })

  it("opens at the preset the page asks, in place of the width the person gave last", async () => {
    mockMatchMedia(true)
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1600)
    window.localStorage.setItem("app.sidePanelWidth", "400")
    renderWithI18n(
      <SidePanelStorageKeyContext value="app.sidePanelWidth">
        <PanelOpener initialPreset="half" />
      </SidePanelStorageKeyContext>,
    )
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))

    expect(screen.getByRole("separator", { name: "Resize the panel" })).toHaveAttribute(
      "aria-valuenow",
      "800",
    )
  })

  it("keeps the width and the full screen the person gave, past the preset the page asks", async () => {
    mockMatchMedia(true)
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1600)
    window.localStorage.setItem("app.sidePanelWidth", "400")
    window.localStorage.setItem("app.sidePanelWidth.fullScreen", "true")
    renderWithI18n(
      <SidePanelStorageKeyContext value="app.sidePanelWidth">
        <PanelOpener initialPreset="half" />
      </SidePanelStorageKeyContext>,
    )
    const opener = screen.getByRole("button", { name: "Memory" })
    await userEvent.click(opener)
    expect(opener.closest("[inert]")).toBeNull()

    expect(window.localStorage.getItem("app.sidePanelWidth")).toBe("400")
    expect(window.localStorage.getItem("app.sidePanelWidth.fullScreen")).toBe("true")
    // The width the person gives next is theirs, from the one the page asked.
    await widenPanel()
    expect(window.localStorage.getItem("app.sidePanelWidth")).toBe("816")
  })

  it("opens at the preset the page asks from its first frame, over a full screen kept", async () => {
    mockMatchMedia(true)
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1600)
    window.localStorage.setItem("app.sidePanelWidth.fullScreen", "true")
    renderWithI18n(
      <SidePanelStorageKeyContext value="app.sidePanelWidth">
        <PanelOpener initialPreset="half" takesFocus={false} />
      </SidePanelStorageKeyContext>,
    )
    const opener = screen.getByRole("button", { name: "Memory" })
    await userEvent.click(opener)

    // A panel that covered the page for a frame would have taken the focus from it.
    expect(opener).toHaveFocus()
    expect(screen.getByRole("separator", { name: "Resize the panel" })).toHaveAttribute(
      "aria-valuenow",
      "800",
    )
  })

  it("says when the person gives a width, by its edge or its menu", async () => {
    mockMatchMedia(true)
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1600)
    const onWidthChosen = vi.fn()
    renderWithI18n(<PanelOpener initialPreset="half" onWidthChosen={onWidthChosen} />)
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))
    // The preset the page asks is no width the person gave.
    expect(onWidthChosen).not.toHaveBeenCalled()

    await widenPanel()
    expect(onWidthChosen).toHaveBeenCalledTimes(1)
    await pickWidth("100%")
    expect(onWidthChosen).toHaveBeenCalledTimes(2)
  })

  it("keeps its one width below a laptop's, whatever preset the page asks", async () => {
    mockMatchMedia(false)
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(800)
    window.localStorage.setItem("app.sidePanelWidth", "400")
    renderWithI18n(
      <SidePanelStorageKeyContext value="app.sidePanelWidth">
        <PanelOpener initialPreset="half" />
      </SidePanelStorageKeyContext>,
    )
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))

    expect(window.localStorage.getItem("app.sidePanelWidth")).toBe("400")
  })

  it("covers the page in full screen, which turns inert, until another width is picked", async () => {
    mockMatchMedia(true)
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1600)
    renderWithI18n(<PanelOpener />)
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))
    const opener = screen.getByRole("button", { name: "Memory" })

    await pickWidth("100%")
    expect(opener.closest("[inert]")).not.toBeNull()
    expect(screen.queryByRole("separator", { name: "Resize the panel" })).not.toBeInTheDocument()

    await pickWidth("33%")
    expect(opener.closest("[inert]")).toBeNull()
    expect(screen.getByRole("separator", { name: "Resize the panel" })).toHaveAttribute(
      "aria-valuenow",
      "533",
    )
  })

  it("opens the next panel in full screen once the person asked for it, until another width", async () => {
    mockMatchMedia(true)
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1600)
    renderWithI18n(
      <SidePanelStorageKeyContext value="app.sidePanelWidth">
        <PanelOpener />
      </SidePanelStorageKeyContext>,
    )
    const opener = screen.getByRole("button", { name: "Memory" })
    await userEvent.click(opener)
    await pickWidth("100%")
    expect(window.localStorage.getItem("app.sidePanelWidth.fullScreen")).toBe("true")

    await userEvent.click(screen.getByRole("button", { name: "Close the panel" }))
    await userEvent.click(opener)
    expect(opener.closest("[inert]")).not.toBeNull()

    await pickWidth("50%")
    expect(window.localStorage.getItem("app.sidePanelWidth.fullScreen")).toBe("false")
  })

  it("names a width given by the edge as its share of the window, until a preset is picked", async () => {
    mockMatchMedia(true)
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1600)
    renderWithI18n(<PanelOpener />)
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))

    // The default width, 384 px, then a step wider: 400 px of a window of 1600.
    await widenPanel()
    await userEvent.click(screen.getByRole("button", { name: "Panel width" }))
    expect(await screen.findByRole("menuitemradio", { name: "25% Custom" })).toHaveAttribute(
      "aria-checked",
      "true",
    )

    await userEvent.click(screen.getByRole("menuitemradio", { name: "50%" }))
    await userEvent.click(screen.getByRole("button", { name: "Panel width" }))
    expect(await screen.findByRole("menuitemradio", { name: "50%" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
    expect(screen.queryByRole("menuitemradio", { name: /Custom/ })).not.toBeInTheDocument()
  })

  it("stays within two thirds of its row, as the layout shows it, by a preset or by a key", async () => {
    // The row the panel docks in measures 900 px: the layout shows the panel 600 px wide at most.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        readonly onResize: ResizeObserverCallback
        constructor(onResize: ResizeObserverCallback) {
          this.onResize = onResize
        }
        observe(target: Element) {
          // Safe: the panel reads the width of the entry's box alone.
          this.onResize(
            [{ target, contentRect: { width: 900 } } as unknown as ResizeObserverEntry],
            this as unknown as ResizeObserver,
          )
        }
        // The menu's positioning observes boxes too, and lets them go.
        unobserve() {}
        disconnect() {}
      },
    )
    mockMatchMedia(true)
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1600)
    renderWithI18n(<PanelOpener />)
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))
    const edge = screen.getByRole("separator", { name: "Resize the panel" })
    expect(edge).toHaveAttribute("aria-valuemax", "600")

    // Half of the window, 800 px, is more than the row gives.
    await pickWidth("50%")
    expect(edge).toHaveAttribute("aria-valuenow", "600")
    // A step narrower moves the width on screen at once.
    edge.focus()
    await userEvent.keyboard("{ArrowRight}")
    expect(edge).toHaveAttribute("aria-valuenow", "584")
  })

  it("names the width the panel got when its limits cut a preset short", async () => {
    mockMatchMedia(true)
    // Half of this window is 1500 px, beyond the 1280 px the panel takes.
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(3000)
    renderWithI18n(<PanelOpener />)
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))

    await pickWidth("50%")

    expect(screen.getByRole("separator", { name: "Resize the panel" })).toHaveAttribute(
      "aria-valuenow",
      "1280",
    )
    await userEvent.click(screen.getByRole("button", { name: "Panel width" }))
    expect(await screen.findByRole("menuitemradio", { name: "43% Custom" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
    expect(screen.getByRole("menuitemradio", { name: "50%" })).toHaveAttribute(
      "aria-checked",
      "false",
    )
  })

  it("forgets a preset once the window changes size, and names the panel's new share", async () => {
    mockMatchMedia(true)
    const innerWidth = vi.spyOn(window, "innerWidth", "get").mockReturnValue(1600)
    renderWithI18n(<PanelOpener />)
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))
    await pickWidth("50%")

    // The panel keeps its 800 px, which are 40% of the wider window.
    innerWidth.mockReturnValue(2000)
    fireEvent(window, new Event("resize"))
    await userEvent.click(screen.getByRole("button", { name: "Panel width" }))

    expect(await screen.findByRole("menuitemradio", { name: "40% Custom" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
  })

  it("forgets a preset once its row changes width, as when the sidebar folds", async () => {
    let resizeRow: (width: number) => void = () => {}
    vi.stubGlobal(
      "ResizeObserver",
      class {
        readonly onResize: ResizeObserverCallback
        constructor(onResize: ResizeObserverCallback) {
          this.onResize = onResize
        }
        observe(target: Element) {
          // The menu's positioning observes boxes too: the row is the one that holds the panel.
          if (!target.querySelector(":scope > aside")) return
          // Safe: the panel reads the width of the entry's box alone.
          resizeRow = (width) =>
            this.onResize(
              [{ target, contentRect: { width } } as unknown as ResizeObserverEntry],
              this as unknown as ResizeObserver,
            )
        }
        // The menu's positioning observes boxes too, and lets them go.
        unobserve() {}
        disconnect() {}
      },
    )
    mockMatchMedia(true)
    const innerWidth = vi.spyOn(window, "innerWidth", "get").mockReturnValue(1600)
    renderWithI18n(<PanelOpener />)
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))
    act(() => resizeRow(1600))
    await pickWidth("50%")

    // The row takes the sidebar's room: the panel keeps its 800 px, which are 40% of it.
    innerWidth.mockReturnValue(2000)
    act(() => resizeRow(2000))
    await userEvent.click(screen.getByRole("button", { name: "Panel width" }))

    expect(await screen.findByRole("menuitemradio", { name: "40% Custom" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
  })

  it("ticks a preset a width given by the edge reads as, with no line of its own", async () => {
    mockMatchMedia(true)
    // The default width, 384 px, then a step wider: 400 px, half of a window of 800.
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(800)
    renderWithI18n(<PanelOpener />)
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))

    await widenPanel()
    await userEvent.click(screen.getByRole("button", { name: "Panel width" }))

    expect(await screen.findByRole("menuitemradio", { name: "50%" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
    expect(screen.queryByRole("menuitemradio", { name: /Custom/ })).not.toBeInTheDocument()
  })

  it("is not offered below a laptop's width, where the panel covers the page already", async () => {
    mockMatchMedia(false)
    renderWithI18n(<PanelOpener />)
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))

    expect(screen.queryByRole("button", { name: "Panel width" })).not.toBeInTheDocument()
  })
})
