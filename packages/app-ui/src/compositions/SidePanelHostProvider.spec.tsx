import { SidebarProvider } from "@bayes-platform/app-ui/components/sidebar"
import { SidePanelFrame } from "@bayes-platform/app-ui/compositions/SidePanelFrame"
import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import { SidePanelHostContext } from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { type ReactNode, useCallback, useContext, useEffect, useEffectEvent, useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { renderWithI18n } from "../test/render-with-i18n"

/** Registers a tab for as long as it is mounted, as a side panel does. */
function TabOwner({ id, takesFocus = true }: { id: string; takesFocus?: boolean }) {
  const host = useContext(SidePanelHostContext)
  const register = host?.register
  // Syncs the host's tab row with this owner: the tab exists while the owner is mounted.
  useEffect(
    () => register?.({ id, title: id, takesFocus, onClose: () => {} }),
    [register, id, takesFocus],
  )
  return null
}

/** Shows the host's state, with a button per tab to bring it forward, for the tests to read. */
function Probe() {
  const host = useContext(SidePanelHostContext)
  if (!host) return null
  return (
    <>
      <output aria-label="Tabs">{host.tabs.map((tab) => tab.id).join(",")}</output>
      <output aria-label="Active">{host.activeTabId}</output>
      <output aria-label="Focus">
        {host.focusRequest ? `${host.focusRequest.id}:${host.focusRequest.count}` : "none"}
      </output>
      {host.tabs.map((tab) => (
        <button key={tab.id} type="button" onClick={() => host.activate(tab.id)}>
          show {tab.id}
        </button>
      ))}
      {host.openers.map((opener) => (
        <button key={opener.id} type="button" onClick={opener.open}>
          open {opener.id}
        </button>
      ))}
    </>
  )
}

const withHost = (owners: ReactNode) => (
  <SidePanelHostProvider>
    <Probe />
    {owners}
  </SidePanelHostProvider>
)

const tabs = () => screen.getByLabelText("Tabs").textContent
const active = () => screen.getByLabelText("Active").textContent

describe("SidePanelHostProvider", () => {
  it("adds a tab at the end of the row, active when the person opened it", () => {
    render(
      withHost(
        <>
          <TabOwner id="a" />
          <TabOwner id="b" />
        </>,
      ),
    )
    expect(tabs()).toBe("a,b")
    expect(active()).toBe("b")
    expect(screen.getByLabelText("Focus")).toHaveTextContent("b:2")
  })

  it("leaves the active tab in front when the page opens one by itself", () => {
    render(
      withHost(
        <>
          <TabOwner id="a" />
          <TabOwner id="b" takesFocus={false} />
        </>,
      ),
    )
    expect(tabs()).toBe("a,b")
    expect(active()).toBe("a")
    expect(screen.getByLabelText("Focus")).toHaveTextContent("a:1")
  })

  it("keeps a tab's place and its active state when its owner mounts again in the same commit", async () => {
    const owners = (bKey: string) =>
      withHost(
        <>
          <TabOwner id="a" />
          <TabOwner key={bKey} id="b" />
          <TabOwner id="c" />
        </>,
      )
    const { rerender } = render(owners("first"))
    fireEvent.click(screen.getByRole("button", { name: "show b" }))
    expect(active()).toBe("b")
    rerender(owners("second"))
    await act(async () => {})
    expect(tabs()).toBe("a,b,c")
    expect(active()).toBe("b")
  })

  it("asks no focus for a tab whose owner mounts again in the same commit, behind another", async () => {
    const owners = (bKey: string) =>
      withHost(
        <>
          <TabOwner id="a" />
          <TabOwner key={bKey} id="b" />
          <TabOwner id="c" />
        </>,
      )
    const { rerender } = render(owners("first"))
    fireEvent.click(screen.getByRole("button", { name: "show a" }))
    rerender(owners("second"))
    await act(async () => {})
    expect(tabs()).toBe("a,b,c")
    expect(active()).toBe("a")
    expect(screen.getByLabelText("Focus")).toHaveTextContent("c:3")
  })

  it("ignores a request to bring forward a tab that is not open", () => {
    function Stranger() {
      const host = useContext(SidePanelHostContext)
      return (
        <button type="button" onClick={() => host?.activate("z")}>
          show z
        </button>
      )
    }
    render(
      withHost(
        <>
          <TabOwner id="a" />
          <Stranger />
        </>,
      ),
    )
    fireEvent.click(screen.getByRole("button", { name: "show z" }))
    expect(active()).toBe("a")
  })

  it("brings a picked tab in front with a focus request, and ignores one that is not open", () => {
    function Picker() {
      const host = useContext(SidePanelHostContext)
      return (
        <>
          <button type="button" onClick={() => host?.show("a")}>
            pick a
          </button>
          <button type="button" onClick={() => host?.show("z")}>
            pick z
          </button>
        </>
      )
    }
    render(
      withHost(
        <>
          <TabOwner id="a" />
          <TabOwner id="b" />
          <Picker />
        </>,
      ),
    )
    expect(screen.getByLabelText("Focus")).toHaveTextContent("b:2")

    fireEvent.click(screen.getByRole("button", { name: "pick a" }))
    expect(active()).toBe("a")
    expect(screen.getByLabelText("Focus")).toHaveTextContent("a:3")

    fireEvent.click(screen.getByRole("button", { name: "pick z" }))
    expect(active()).toBe("a")
    expect(screen.getByLabelText("Focus")).toHaveTextContent("a:3")
  })

  it("activates the tab on the left of the active tab that closes, else the next", async () => {
    const { rerender } = render(
      withHost(
        <>
          <TabOwner key="a" id="a" />
          <TabOwner key="b" id="b" />
          <TabOwner key="c" id="c" />
        </>,
      ),
    )
    fireEvent.click(screen.getByRole("button", { name: "show b" }))
    rerender(
      withHost(
        <>
          <TabOwner key="a" id="a" />
          <TabOwner key="c" id="c" />
        </>,
      ),
    )
    await act(async () => {})
    expect(tabs()).toBe("a,c")
    expect(active()).toBe("a")
    rerender(withHost(<TabOwner key="c" id="c" />))
    await act(async () => {})
    expect(tabs()).toBe("c")
    expect(active()).toBe("c")
  })
})

/** A page's tab that its opener opens and its close button closes, as the settings are. */
function OpenableTab({ id, isDefault }: { id: string; isDefault?: boolean }) {
  const [isOpen, setIsOpen] = useState(false)
  const open = useCallback(() => setIsOpen(true), [])
  useSidePanelOpener({ id, title: id, isDefault, open })
  return isOpen ? <ClosableTabOwner id={id} onClose={() => setIsOpen(false)} /> : null
}

/** Registers a tab with its close button, for as long as it is mounted. */
function ClosableTabOwner({ id, onClose }: { id: string; onClose: () => void }) {
  const register = useContext(SidePanelHostContext)?.register
  const close = useEffectEvent(onClose)
  // Syncs the host's tab row with this owner: the tab exists while the owner is mounted.
  useEffect(
    () => register?.({ id, title: id, takesFocus: true, onClose: () => close() }),
    [register, id],
  )
  return null
}

/** ⌘J on an Apple system, Ctrl+J elsewhere: the keys of both, whichever system runs the tests. */
const pressShortcut = () => userEvent.keyboard("{Meta>}{Control>}j{/Control}{/Meta}")

describe("SidePanelHostProvider's shortcut", () => {
  const withShortcut = (owners: ReactNode) => (
    <SidePanelHostProvider shortcutKey="J">
      <Probe />
      {owners}
    </SidePanelHostProvider>
  )

  it("opens the first thing the page can open while the panel never showed", async () => {
    render(
      withShortcut(
        <>
          <OpenableTab id="settings" />
          <OpenableTab id="memory" />
        </>,
      ),
    )
    await pressShortcut()
    await waitFor(() => expect(tabs()).toBe("settings"))
  })

  it("opens the page's default opener first, wherever it stands among the others", async () => {
    render(
      withShortcut(
        <>
          <OpenableTab id="memory" />
          <OpenableTab id="settings" isDefault />
        </>,
      ),
    )
    await pressShortcut()
    await waitFor(() => expect(tabs()).toBe("settings"))
  })

  it("closes every tab, then opens the panel again on the one that was in front", async () => {
    render(
      withShortcut(
        <>
          <OpenableTab id="settings" />
          <OpenableTab id="memory" />
        </>,
      ),
    )
    await pressShortcut()
    await waitFor(() => expect(tabs()).toBe("settings"))
    const host = screen.getByLabelText("Tabs")
    await act(async () => {
      // The memory opens from the « + » menu in the app; its opener is reached here directly.
      fireEvent.click(screen.getByRole("button", { name: "open memory" }))
    })
    await waitFor(() => expect(active()).toBe("memory"))

    await pressShortcut()
    await waitFor(() => expect(host).toHaveTextContent(/^$/))

    await pressShortcut()
    await waitFor(() => expect(tabs()).toBe("memory"))
    expect(active()).toBe("memory")
  })

  it("opens the panel again on the tab in front at the close-all, whatever its place in the row", async () => {
    render(
      withShortcut(
        <>
          <OpenableTab id="settings" />
          <OpenableTab id="memory" />
        </>,
      ),
    )
    await pressShortcut()
    await waitFor(() => expect(tabs()).toBe("settings"))
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "open memory" }))
    })
    await waitFor(() => expect(tabs()).toBe("settings,memory"))
    // The settings in front, with the memory on their right.
    fireEvent.click(screen.getByRole("button", { name: "show settings" }))
    expect(active()).toBe("settings")

    await pressShortcut()
    await waitFor(() => expect(tabs()).toBe(""))

    await pressShortcut()
    await waitFor(() => expect(tabs()).toBe("settings"))
    expect(active()).toBe("settings")
  })

  it("opens the panel again on the tab in front when the row's button closed it", async () => {
    /** The row's close action, as the host's options button calls it. */
    function CloseAllButton() {
      const host = useContext(SidePanelHostContext)
      return (
        <button type="button" onClick={() => host?.closeAll()}>
          close all
        </button>
      )
    }
    render(
      withShortcut(
        <>
          <CloseAllButton />
          <OpenableTab id="settings" />
          <OpenableTab id="memory" />
        </>,
      ),
    )
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "open settings" }))
      fireEvent.click(screen.getByRole("button", { name: "open memory" }))
    })
    await waitFor(() => expect(tabs()).toBe("settings,memory"))
    fireEvent.click(screen.getByRole("button", { name: "show settings" }))

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "close all" }))
    })
    await waitFor(() => expect(tabs()).toBe(""))

    await pressShortcut()
    await waitFor(() => expect(tabs()).toBe("settings"))
  })

  it("leaves the keys to the browser on a page with nothing to open", async () => {
    render(withShortcut(null))
    const event = new KeyboardEvent("keydown", {
      key: "j",
      metaKey: true,
      ctrlKey: true,
      cancelable: true,
    })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  })

  it("opens with ⌘J unless the shell gives another key", async () => {
    render(withHost(<OpenableTab id="settings" />))
    await pressShortcut()
    await waitFor(() => expect(tabs()).toBe("settings"))
  })

  it("has no shortcut when the shell gives none", async () => {
    render(
      <SidePanelHostProvider shortcutKey={null}>
        <Probe />
        <OpenableTab id="settings" />
      </SidePanelHostProvider>,
    )
    await pressShortcut()
    expect(tabs()).toBe("")
  })
})

describe("SidePanelFrame", () => {
  it("gives its element to a callback ref, and takes it back when it unmounts", () => {
    const ref = vi.fn((_element: HTMLElement | null) => () => {})
    const { unmount } = renderWithI18n(
      <SidebarProvider>
        <SidePanelFrame labelledBy="title" onEscape={() => {}} header={() => null} ref={ref}>
          <h2 id="title">Memory</h2>
        </SidePanelFrame>
      </SidebarProvider>,
    )
    expect(ref).toHaveBeenLastCalledWith(screen.getByRole("complementary"))
    unmount()
    expect(ref).toHaveBeenLastCalledWith(null)
  })
})
