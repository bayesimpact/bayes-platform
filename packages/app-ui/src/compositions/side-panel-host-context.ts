import type { ReactNode } from "react"
import { createContext } from "react"
import type { WidthPreset } from "./use-side-panel-width"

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
 * What a page can open in the side panel, which the panel lists behind its « + » button while it
 * shows: the page's own buttons leave its bar then.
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
   * Closes the panel, every tab with it, or opens it again on the tab that was in front last,
   * else on the first opener; says whether it did either, as a page with nothing to open does not.
   */
  toggle: () => boolean
  /** The letter that opens and closes the panel with the system's command key, if any. */
  shortcutKey?: string
}

/**
 * The tabs of the side panel. The shell of an app provides it with `SidePanelHostProvider` and
 * renders the host that shows them. Without a provider, a `SidePanel` renders alone.
 */
export const SidePanelHostContext = createContext<SidePanelHostState | null>(null)
