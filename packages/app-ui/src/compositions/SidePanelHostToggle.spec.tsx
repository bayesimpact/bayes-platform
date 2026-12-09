import { SidebarProvider } from "@bayes-platform/app-ui/components/sidebar"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import { SidePanelHost } from "@bayes-platform/app-ui/compositions/SidePanelHost"
import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import { SidePanelHostToggle } from "@bayes-platform/app-ui/compositions/SidePanelHostToggle"
import { SidePanelHostContext } from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useCallback, useContext, useEffect, useEffectEvent, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { renderWithI18n } from "../test/render-with-i18n"

/** A page's tab that its opener opens, registered with its close button while it is open. */
function OpenableTab({ id }: { id: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const open = useCallback(() => setIsOpen(true), [])
  useSidePanelOpener({ id, title: id, open })
  return isOpen ? <TabOwner id={id} onClose={() => setIsOpen(false)} /> : null
}

function TabOwner({ id, onClose }: { id: string; onClose: () => void }) {
  const register = useContext(SidePanelHostContext)?.register
  const close = useEffectEvent(onClose)
  // Syncs the host's tab row with this owner: the tab exists while the owner is mounted.
  useEffect(
    () => register?.({ id, title: id, takesFocus: false, onClose: () => close() }),
    [register, id],
  )
  return <output aria-label="Open tab">{id}</output>
}

describe("SidePanelHostToggle", () => {
  it("shows the panel, naming the shortcut, and leaves while the panel shows", async () => {
    renderWithI18n(
      <SidePanelHostProvider shortcutKey="J">
        <SidePanelHostToggle />
        <OpenableTab id="settings" />
      </SidePanelHostProvider>,
    )
    const show = await screen.findByRole("button", { name: "Show the side panel" })
    expect(show).toHaveAttribute("aria-keyshortcuts", expect.stringMatching(/\+J$/))

    await userEvent.click(show)
    expect(await screen.findByLabelText("Open tab")).toHaveTextContent("settings")
    expect(screen.queryByRole("button", { name: "Show the side panel" })).not.toBeInTheDocument()

    // The shortcut hides the panel, and the button comes back.
    const modifier = show.getAttribute("aria-keyshortcuts")?.startsWith("Meta") ? "Meta" : "Control"
    await userEvent.keyboard(`{${modifier}>}j{/${modifier}}`)
    expect(screen.queryByLabelText("Open tab")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Show the side panel" })).toBeInTheDocument()
  })

  it("lists on hover the tabs the page can open, each of which shows the panel on it", async () => {
    renderWithI18n(
      <SidePanelHostProvider shortcutKey="J">
        <SidePanelHostToggle />
        <OpenableTab id="settings" />
        <OpenableTab id="memory" />
      </SidePanelHostProvider>,
    )

    await userEvent.hover(await screen.findByRole("button", { name: "Show the side panel" }))
    const items = await screen.findAllByRole("menuitem")
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringMatching(/^Show the side panel.*J$/),
      "settings",
      "memory",
    ])

    await userEvent.click(screen.getByRole("menuitem", { name: "memory" }))
    expect(await screen.findByLabelText("Open tab")).toHaveTextContent("memory")
  })

  it("shows no button on a page with nothing to open in the panel", () => {
    renderWithI18n(
      <SidePanelHostProvider shortcutKey="J">
        <SidePanelHostToggle />
      </SidePanelHostProvider>,
    )
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("shows no button outside a host", () => {
    renderWithI18n(<SidePanelHostToggle />)
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("is a plain button to assistive technologies, since its press shows the panel", async () => {
    renderWithI18n(
      <SidePanelHostProvider shortcutKey="J">
        <SidePanelHostToggle />
        <OpenableTab id="settings" />
      </SidePanelHostProvider>,
    )
    const show = await screen.findByRole("button", { name: "Show the side panel" })
    expect(show).not.toHaveAttribute("aria-haspopup", "menu")
    expect(show).not.toHaveAttribute("aria-expanded")
  })
})

/** A page whose one panel its opener shows, as a person opens the settings. */
function PageWithPanel() {
  const [isOpen, setIsOpen] = useState(false)
  const open = useCallback(() => setIsOpen(true), [])
  useSidePanelOpener({ id: "settings", title: "Settings", open })
  return isOpen ? (
    <SidePanel id="settings" title="Settings" onClose={() => setIsOpen(false)}>
      <p>What the agent does</p>
    </SidePanel>
  ) : null
}

/** The app's shell: the bar's button, the page, then the host of its panels, beside it. */
function renderShell() {
  return renderWithI18n(
    <SidePanelHostProvider shortcutKey="J">
      <SidebarProvider>
        <header>
          <SidePanelHostToggle />
        </header>
        <PageWithPanel />
        <SidePanelHost />
      </SidebarProvider>
    </SidePanelHostProvider>,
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

/** Opens the panel from the bar's button, by the keyboard. */
async function openFromBarByKeyboard() {
  screen.getByRole("button", { name: "Show the side panel" }).focus()
  await userEvent.keyboard("{Enter}")
  expect(await screen.findByRole("tab", { name: "Settings" })).toHaveFocus()
}

describe("SidePanelHostToggle's focus", () => {
  // A failed assertion must not leave the next test on a mocked breakpoint.
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("comes back to the bar's button when Escape closes the panel it opened", async () => {
    mockMatchMedia(true)
    renderShell()
    await openFromBarByKeyboard()

    await userEvent.keyboard("{Escape}")
    await act(async () => {})

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Show the side panel" })).toHaveFocus()
  })

  it("comes back to the bar's button when the panel's options close it", async () => {
    mockMatchMedia(true)
    renderShell()
    await openFromBarByKeyboard()

    screen.getByRole("button", { name: "Panel options" }).focus()
    await userEvent.keyboard("{Enter}")
    const closePanel = await screen.findByRole("button", { name: "Close the panel" })
    closePanel.focus()
    await userEvent.keyboard("{Enter}")
    await act(async () => {})

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Show the side panel" })).toHaveFocus()
  })

  it("comes back to the bar's button when the panel that covered the page closes", async () => {
    mockMatchMedia(false)
    renderShell()
    await openFromBarByKeyboard()

    await userEvent.click(screen.getByRole("button", { name: "Close the panel" }))
    await act(async () => {})

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Show the side panel" })).toHaveFocus()
  })
})
