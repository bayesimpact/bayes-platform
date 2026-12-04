import type { SubAgentInputDto } from "@bayes-platform/studio-contracts"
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
 * The panel of the agent's settings: whether it shows, its tab, and the changes it holds that
 * are not saved, which it is asked about before they could be lost.
 */
export type AgentSettingsPanelState = {
  isOpen: boolean
  /**
   * Whether the panel shows because the page opened it, not the person: it then opens at half
   * the room it shares with the page beside the sidebar and leaves the focus where it is, until the person closes or opens it.
   */
  isOpenedByItself: boolean
  /** Opens the panel, or closes it as `close` does. */
  toggle: () => void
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
 * How the panel's `SidePanel` opens: at half the room it shares with the page beside the sidebar,
 * with the focus left on the page, when the page opened it by itself, else at the width the person gave it last, taking the focus.
 */
export const openingOf = ({
  isOpenedByItself,
}: Pick<AgentSettingsPanelState, "isOpenedByItself">) =>
  isOpenedByItself
    ? ({ initialPreset: "half", takesFocus: false } as const)
    : ({ takesFocus: true } as const)

/** The state of the settings panel, which the agent's frame holds for all its pages. */
export function useAgentSettingsPanel(): AgentSettingsPanelState {
  const state = useContext(AgentSettingsPanelContext)
  if (!state) throw new Error("useAgentSettingsPanel needs an AgentSettingsPanelProvider above it")
  return state
}
