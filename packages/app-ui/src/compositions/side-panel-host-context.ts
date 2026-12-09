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
}

/**
 * The tabs of the side panel. The shell of an app provides it with `SidePanelHostProvider` and
 * renders the host that shows them. Without a provider, a `SidePanel` renders alone.
 */
export const SidePanelHostContext = createContext<SidePanelHostState | null>(null)
