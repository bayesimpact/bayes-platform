import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import { useStoredPanelOpening } from "@bayes-platform/app-ui/compositions/use-stored-panel-opening"
import type { ReactNode } from "react"

/** Tailwind's `lg`, from which the side panel docks beside the page. */
const DOCKED_QUERY = "(min-width: 64rem)"

export type DefaultPanelOptions = {
  /** The id of the panel's tab in the side panel. */
  id: string
  /** Where this device keeps whether the person left the panel open or closed. */
  storageKey: string
  /** What the side panel's menus name it, as its tab does. */
  title: string
  icon: ReactNode
}

/**
 * The panel a page always offers, the page's default tab in the side panel: the bar's side panel
 * button and ⌘J open it first, and the panel's « + » menu lists it while its tab is closed. It
 * shows by itself where the window has room for it, until the person opens or closes its tab:
 * this device then keeps that choice under `storageKey`, whatever the window's width. A panel
 * that shows by itself leaves the focus on the page, unless it covers the page (`SidePanel`);
 * one the person opens takes it. Only the panel that shows gets `close`.
 */
export function useDefaultPanel({ id, storageKey, title, icon }: DefaultPanelOptions) {
  const opening = useStoredPanelOpening({ storageKey, roomQuery: DOCKED_QUERY })
  // The panel in the side panel's menus, the page's default.
  useSidePanelOpener({ id, title, icon, isDefault: true, open: opening.open })
  return { id, ...opening }
}
