import type { SidePanelOpener } from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import {
  type StoredPanelOpeningOptions,
  useStoredPanelOpening,
} from "@bayes-platform/app-ui/compositions/use-stored-panel-opening"

/** Tailwind's `lg`, from which the side panel docks beside the page. */
const DOCKED_QUERY = "(min-width: 64rem)"

/** The panel's tab and its line in the side panel's menus, and where the device keeps its choice. */
export type DefaultPanelOptions = Pick<SidePanelOpener, "id" | "title" | "icon"> &
  Pick<StoredPanelOpeningOptions, "storageKey">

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
