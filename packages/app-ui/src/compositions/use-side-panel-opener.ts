import { useContext, useLayoutEffect, useRef } from "react"
import { SidePanelHostContext, type SidePanelOpener } from "./side-panel-host-context"

/**
 * Declares to the side panel what the page can open in it, for as long as the page is mounted:
 * the panel lists it behind its « + » button. `null` declares nothing, as a page does while it
 * has nothing to open. Without a host, it does nothing.
 *
 * The title, icon and shortcut are what the menu shows: elements that keep their identity from
 * one render to the next, as the React Compiler keeps them, or the host's list changes at each.
 */
export function useSidePanelOpener(opener: SidePanelOpener | null): void {
  const registerOpener = useContext(SidePanelHostContext)?.registerOpener
  // What the host calls when the person picks the opener: the page's latest, which may change at
  // each render without the opener registering again.
  const openRef = useRef(opener?.open)
  // Syncs what the host calls with the page's latest.
  useLayoutEffect(() => {
    openRef.current = opener?.open
  })
  const id = opener?.id
  const title = opener?.title
  const icon = opener?.icon
  const shortcut = opener?.shortcut
  // Syncs the host's openers with what this page declares, before the first paint.
  useLayoutEffect(() => {
    if (!registerOpener || id === undefined) return
    return registerOpener({ id, title, icon, shortcut, open: () => openRef.current?.() })
  }, [registerOpener, id, title, icon, shortcut])
}
