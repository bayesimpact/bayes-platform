import { type LiveSettingsDrafts, useAgentSettingsPanel } from "../agent-settings-panel-context"

/**
 * What a tab saved by its own button holds: its changes not saved yet, else what was last saved.
 * The panel keeps them, not the tab, which goes away when another tab shows: they are still
 * there when the person comes back, and the panel asks before they are lost.
 */
export function useLiveDraft<TKey extends keyof LiveSettingsDrafts>(
  key: TKey,
  saved: NonNullable<LiveSettingsDrafts[TKey]>,
) {
  const { liveDrafts, setLiveDraft } = useAgentSettingsPanel()
  const draft = liveDrafts[key]
  const savedText = JSON.stringify(saved)
  return {
    value: draft ?? saved,
    hasChanges: draft !== undefined && JSON.stringify(draft) !== savedText,
    /** Keeps a change, or forgets it once the tab is back on what was saved. */
    setValue: (next: NonNullable<LiveSettingsDrafts[TKey]>) =>
      setLiveDraft(key, JSON.stringify(next) === savedText ? undefined : next),
    /** Puts the tab back on what was last saved. */
    reset: () => setLiveDraft(key, undefined),
  }
}
