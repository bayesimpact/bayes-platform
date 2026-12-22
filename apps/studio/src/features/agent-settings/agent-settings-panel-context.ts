import type { SubAgentInputDto } from "@bayes-platform/studio-contracts"
import { msg } from "@lingui/core/macro"
import { createContext, type RefObject, useContext } from "react"
import type { SettingsTab } from "./settings-tabs"

/**
 * What the person changed in the tabs saved by their own button and did not save yet: a tab
 * holds its entry only while it differs from what was last saved.
 */
export type LiveSettingsDrafts = {
  subAgents?: SubAgentInputDto[]
}

/** What the form of the draft's settings lets the panel ask of its autosave. */
export type AutosaveHandle = {
  /** Whether the draft holds everything the form shows. */
  isSaved: () => boolean
  /**
   * Saves at once what waits for its pause, then answers: whether the draft holds the form, or
   * not, for a value the rules refuse or a save the API refused.
   */
  flush: (onSettled: (isSaved: boolean) => void) => void
  /** Puts the form back on what the draft holds. */
  discard: () => void
}

/**
 * How the panel came to show: the page opened it by itself (`byPage`), the person left it open
 * on this device before or gave a width to the panel the page opened (`leftOpen`), or the person
 * opened it here (`byPerson`).
 */
export type SettingsPanelOpening = "byPage" | "leftOpen" | "byPerson"

/**
 * The panel of the agent's settings: whether it shows, its tab, and the changes it holds that
 * are not saved, which it is asked about before they could be lost.
 */
export type AgentSettingsPanelState = {
  draftGeneration: number
  onDraftReplaced: () => void
  isOpen: boolean
  /** How the panel came to show, while it shows. */
  opening: SettingsPanelOpening | null
  /**
   * Closes the panel once nothing is left to lose: it saves what the autosave waits to save,
   * and asks before it drops a change that cannot be saved, or that waits for its Save button.
   */
  close: () => void
  /** The tab the URL names, which the panel checks against the tabs of the agent. */
  tab: string | undefined
  /** Shows a tab, and names it in the URL. */
  showTab: (tab: SettingsTab) => void
  /**
   * Keeps the width the person gave the panel the page opened, for the next pages of the agent,
   * in place of the half it opened at.
   */
  keepWidth: () => void
  /**
   * Saves at once what the autosave waits to save, then answers whether the panel holds no
   * change left unsaved: who would replace the draft under the panel asks first.
   */
  settle: (onSettled: (hasNothingUnsaved: boolean) => void) => void
  liveDrafts: LiveSettingsDrafts
  /** Keeps what a tab holds unsaved, or forgets it with `undefined`. */
  setLiveDraft: <TKey extends keyof LiveSettingsDrafts>(
    key: TKey,
    draft: LiveSettingsDrafts[TKey],
  ) => void
  /** Where the form of the draft's settings puts its handle while it shows. */
  autosaveRef: RefObject<AutosaveHandle | null>
}

export const AgentSettingsPanelContext = createContext<AgentSettingsPanelState | null>(null)

/**
 * The id of the settings' tab in the side panel: every page of the agent renders the panel with
 * it, so its tab keeps its place and its active state from one page to the next.
 */
export const SETTINGS_PANEL_ID = "agent-settings"

/** The name of the settings' panel: its tab's, and its line's in the side panel's menus. */
export const SETTINGS_PANEL_TITLE = msg({
  message: "Settings",
  comment: "The panel of the agent's settings, and its tab and its line in the side panel's menus",
})

/**
 * How the panel's `SidePanel` opens. Opened by the page, at half the room it shares with the
 * page beside the sidebar, until the person gives it a width; found open from before, at the
 * width the person gave it last; both leave the focus on the page. Opened by the person, it
 * takes the focus. Each page of the agent shows its own panel, which opens this way.
 */
export const openingOf = ({
  opening,
  keepWidth,
}: Pick<AgentSettingsPanelState, "opening" | "keepWidth">) => {
  switch (opening) {
    case "byPage":
      return { initialPreset: "half", takesFocus: false, onWidthChosen: keepWidth } as const
    case "leftOpen":
      return { takesFocus: false } as const
    case "byPerson":
    case null:
      return { takesFocus: true } as const
    default:
      return opening satisfies never
  }
}

/** The state of the settings panel, which the agent's frame holds for all its pages. */
export function useAgentSettingsPanel(): AgentSettingsPanelState {
  const state = useContext(AgentSettingsPanelContext)
  if (!state) throw new Error("useAgentSettingsPanel needs an AgentSettingsPanelProvider above it")
  return state
}
