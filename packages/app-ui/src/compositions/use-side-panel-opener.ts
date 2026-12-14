import {
  SidePanelHostContext,
  type SidePanelOpener,
} from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useContext, useEffectEvent, useLayoutEffect, useRef, useState } from "react"

/**
 * Declares to the side panel what the page can open in it, for as long as the page is mounted:
 * the menus of the bar's side panel button and of the panel's « + » button list it. `null`
 * declares nothing, as a page does while it
 * has nothing to open. Without a host, it does nothing.
 *
 * It registers once per id, as `SidePanel` registers its tab: a change of the title, the icon or
 * the shortcut updates the opener in its place. The host compares these by value, an element by
 * its type and props, so a page that makes its icon again at each render, where the React
 * Compiler does not keep it, updates nothing.
 */
export function useSidePanelOpener(opener: SidePanelOpener | null): void {
  const host = useContext(SidePanelHostContext)
  const registerOpener = host?.registerOpener
  const updateOpener = host?.updateOpener
  // What the host calls when the person picks the opener: the page's latest, which may change at
  // each render without the opener updating.
  const openRef = useRef(opener?.open)
  // Syncs what the host calls with the page's latest.
  useLayoutEffect(() => {
    openRef.current = opener?.open
  })
  // One function for the opener's life, which calls the page's latest.
  const [open] = useState(() => () => openRef.current?.())
  const id = opener?.id
  const title = opener?.title
  const icon = opener?.icon
  const shortcut = opener?.shortcut
  const isDefault = opener?.isDefault
  const openerOf = useEffectEvent(
    (openerId: string): SidePanelOpener => ({
      id: openerId,
      title,
      icon,
      shortcut,
      isDefault,
      open,
    }),
  )
  // Syncs the host's openers with what this page declares, before the first paint: the opener
  // exists while the page is mounted and declares it.
  useLayoutEffect(() => {
    if (!registerOpener || id === undefined) return
    return registerOpener(openerOf(id))
  }, [registerOpener, id])
  // Syncs the opener with what the page shows in it.
  useLayoutEffect(() => {
    if (!updateOpener || id === undefined) return
    updateOpener({ id, title, icon, shortcut, isDefault, open })
  }, [updateOpener, id, title, icon, shortcut, isDefault, open])
}
