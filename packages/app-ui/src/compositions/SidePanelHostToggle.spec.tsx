import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import { SidePanelHostToggle } from "@bayes-platform/app-ui/compositions/SidePanelHostToggle"
import { SidePanelHostContext } from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useCallback, useContext, useEffect, useEffectEvent, useState } from "react"
import { describe, expect, it } from "vitest"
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
})
