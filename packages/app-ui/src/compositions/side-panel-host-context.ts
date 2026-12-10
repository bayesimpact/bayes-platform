import type { WidthPreset } from "@bayes-platform/app-ui/compositions/use-side-panel-width"
import type { ReactNode } from "react"
import { createContext } from "react"

/**
 * How long, in milliseconds, the pointer rests on a button of the side panel before its menu
 * opens: a pointer that only crosses it opens nothing.
 */
export const SIDE_PANEL_MENU_HOVER_DELAY = 150

/** A tab of the side panel: what its owner registers, and what the host shows in the tab row. */
export type SidePanelTab = {
  id: string
  title: ReactNode
  description?: ReactNode
  /** Whether the person opened it: it then comes in front and takes the focus. */
  takesFocus: boolean
  initialPreset?: WidthPreset
  onClose: () => void
  onWidthChosen?: () => void
}

/**
 * What a page can open in the side panel: the bar's button lists it in its menu while the panel
 * is closed, and the panel's « + » button while its tab is not open.
 */
export type SidePanelOpener = {
  /** The id of the tab it opens, by which the menu knows the tab is open already. */
  id: string
  title: ReactNode
  icon?: ReactNode
  /** The keys that open it from anywhere on the page, as its button shows them. */
  shortcut?: ReactNode
  /** Whether the panel's button opens it, before any tab was in front, rather than the first opener. */
  isDefault?: boolean
  /** Opens its tab, which comes in front and takes the focus. */
  open: () => void
}

export type SidePanelHostState = {
  tabs: SidePanelTab[]
  activeTabId: string | null
  /** Adds the tab and returns the function that removes it. */
  register: (tab: SidePanelTab) => () => void
  /** Replaces the fields of the registered tab with the same id, keeping its place. */
  update: (tab: SidePanelTab) => void
  activate: (id: string) => void
  /**
   * Brings the open tab with that id in front and gives it the focus, as the person's pick of
   * what it shows asks. A tab that is not open stays closed: its panel, as it mounts, takes the
   * focus by itself.
   */
  show: (id: string) => void
  /** The element in which the owner of the tab renders its body. */
  bodyOf: (id: string) => HTMLElement | null
  setBody: (id: string, element: HTMLElement | null) => void
  /** Asks the host to move the focus into a tab; `count` changes at each request. */
  focusRequest: { id: string; count: number } | null
  /** What the page can open in the panel, in the order it declared them. */
  openers: SidePanelOpener[]
  /**
   * Adds an opener and returns the function that removes it. An opener with the id of one
   * already there replaces it, in its place.
   */
  registerOpener: (opener: SidePanelOpener) => () => void
  /** Replaces the registered opener with the same id, keeping its place. */
  updateOpener: (opener: SidePanelOpener) => void
  /**
   * Closes the panel, every tab with it: the tab in front then is the one the panel opens on
   * again.
   */
  closeAll: () => void
  /**
   * Closes the panel, every tab with it, or opens it again on the tab that was in front last,
   * else on the page's default opener (`isDefault`), else on its first one; says whether it did
   * either, as a page with nothing to open does not.
   */
  toggle: () => boolean
  /** Keeps the bar's button that shows the panel, as a callback ref, while it is on the page. */
  setBarButton: (element: HTMLButtonElement | null) => void
  /**
   * Gives the focus to the bar's button, where it goes back when the last tab closes with
   * nothing else to go back to.
   */
  focusBarButton: () => void
  /** The letter that opens and closes the panel with the system's command key, if any. */
  shortcutKey?: string
}

/**
 * The tabs of the side panel. The shell of an app provides it with `SidePanelHostProvider` and
 * renders the host that shows them. Without a provider, a `SidePanel` renders alone.
 */
export const SidePanelHostContext = createContext<SidePanelHostState | null>(null)
