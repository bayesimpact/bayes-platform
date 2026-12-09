import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import { useSidePanelTabState } from "@bayes-platform/app-ui/compositions/use-side-panel-tab"
import { isApplePlatform, useStoredFlag } from "@bayes-platform/frontend-lib"
import { Trans, useLingui } from "@lingui/react/macro"
import { useBlocker, useNavigate, useSearch } from "@tanstack/react-router"
import { SlidersHorizontalIcon } from "lucide-react"
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { ShortcutHint } from "@/components/shared/ShortcutHint"
import {
  AgentSettingsPanelContext,
  type AgentSettingsPanelState,
  type AutosaveHandle,
  type LiveSettingsDrafts,
  SETTINGS_PANEL_ID,
  type SettingsPanelOpening,
} from "../agent-settings-panel-context"

/**
 * The key that opens and closes the settings, with the system's command key: ⌘J on an Apple
 * system, Ctrl+J elsewhere, the key that toggles a panel in a code editor. Open behind another
 * tab of the side panel, the settings come forward instead. It is a letter on
 * purpose: a sign such as the period sits behind Shift on some keyboards, AZERTY among them, and
 * a shortcut on it fails there.
 */
export const SETTINGS_SHORTCUT_KEY = "J"

/** The agent a page belongs to, read from the params of its route: none outside an agent's pages. */
const agentIdOf = (params: object) => ("agentId" in params ? params.agentId : undefined)

/**
 * How the panel shows as the agent's pages open, if it does: as a link asks, else as the person
 * left it on this device, else by itself where the window has room for it.
 */
const initialOpeningOf = (
  isAsked: boolean | undefined,
  isLeftOpen: boolean | null,
  isRoomy: boolean,
): SettingsPanelOpening | null => {
  if (isAsked !== undefined) return isAsked ? "byPage" : null
  if (isLeftOpen !== null) return isLeftOpen ? "leftOpen" : null
  return isRoomy ? "byPage" : null
}

export type AgentSettingsPanelProviderProps = {
  /** Whether a link asks the panel open or closed as the agent's pages open. */
  isAsked?: boolean
  /**
   * Whether the window keeps room for the playground beside the panel, which then opens by
   * itself while the person never closed or opened it on this device.
   */
  isRoomy: boolean
  children: ReactNode
}

/**
 * Keeps the settings panel open or closed across the pages of an agent: a panel the person
 * opened on a new conversation is still there once their first message opened the conversation.
 * This device keeps it as the person left it, for the next agents and visits: a link that asks
 * it open or closed wins, and a person who never chose finds it open on a wide window.
 * Its shortcut opens and closes it from anywhere on these pages, a field included, and brings
 * its tab forward when another tab of the side panel is in front.
 *
 * It also keeps what the panel holds unsaved, and is the one place that is asked before any of
 * it could be lost, as the editor of apps/web's Studio does:
 * - the form of the draft saves by itself: before the panel closes, a page changes or the
 *   history of the versions opens, what waits for its pause is saved at once (`settle`);
 * - a change that cannot be saved (a value the rules refuse, a save the API refused) and a tab
 *   that waits for its Save button (the sub-agents) ask whether to discard them.
 *   What such a tab holds lives here, so it follows the person from tab to tab and from one
 *   page of the agent to the next: it asks when the panel closes, or when they leave the agent;
 * - the browser asks before it reloads or closes the page on any of these.
 */
export function AgentSettingsPanelProvider({
  isAsked,
  isRoomy,
  children,
}: AgentSettingsPanelProviderProps) {
  const { t } = useLingui()
  const navigate = useNavigate()
  const tab = useSearch({ strict: false, select: (search) => search.tab })
  const isSettingsInUrl = useSearch({
    strict: false,
    select: (search) => search.settings !== undefined,
  })
  const [isLeftOpen, storeIsLeftOpen] = useStoredFlag("studio.settingsPanelOpen")
  const [opening, setOpening] = useState(() => initialOpeningOf(isAsked, isLeftOpen, isRoomy))
  const isOpen = opening !== null
  const [liveDrafts, setLiveDrafts] = useState<LiveSettingsDrafts>({})
  const [isAskingToClose, setIsAskingToClose] = useState(false)
  const autosaveRef = useRef<AutosaveHandle | null>(null)
  // The settings' tab in the side panel, which the shell gives: none outside it.
  const panelTab = useSidePanelTabState(SETTINGS_PANEL_ID)
  const hasLiveDrafts = Object.values(liveDrafts).some((draft) => draft !== undefined)

  /** Saves at once what the form of the draft waits to save: no form on screen has nothing to save. */
  const flushAutosave = (onSettled: (isSaved: boolean) => void) => {
    const autosave = autosaveRef.current
    if (autosave) autosave.flush(onSettled)
    else onSettled(true)
  }
  const showTab = (next: string | undefined) =>
    void navigate({ to: ".", search: (previous) => ({ ...previous, tab: next }), replace: true })
  const closeNow = () => {
    setOpening(null)
    storeIsLeftOpen(false)
    setIsAskingToClose(false)
    setLiveDrafts({})
    // The URL names the tab of an open panel only: the panel opens again on its first tab. A
    // link's ask to open it is spent: a reload finds the panel as the person left it.
    if (tab !== undefined || isSettingsInUrl) {
      void navigate({
        to: ".",
        search: (previous) => ({ ...previous, tab: undefined, settings: undefined }),
        replace: true,
      })
    }
  }
  const close = () => {
    if (!isOpen) return
    flushAutosave((isSaved) => (isSaved && !hasLiveDrafts ? closeNow() : setIsAskingToClose(true)))
  }
  const open = () => {
    setOpening("byPerson")
    storeIsLeftOpen(true)
  }
  const toggle = () => {
    // Open behind another tab of the side panel, the settings come forward rather than close.
    if (isOpen && panelTab?.isOpen && !panelTab.isActive) panelTab.activate()
    else if (isOpen) close()
    else open()
  }
  const setLiveDraft: AgentSettingsPanelState["setLiveDraft"] = (key, draft) =>
    setLiveDrafts((drafts) => ({ ...drafts, [key]: draft }))
  // While the side panel shows, the settings open from its « + » menu, in place of their button.
  useSidePanelOpener({
    id: SETTINGS_PANEL_ID,
    title: t`Agent Settings`,
    icon: <SlidersHorizontalIcon aria-hidden />,
    shortcut: <ShortcutHint letter={SETTINGS_SHORTCUT_KEY} />,
    open,
  })

  const toggleByShortcut = useEffectEvent(toggle)
  // The shortcut is a key of the window, which an effect subscribes to.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const hasModifier = isApplePlatform() ? event.metaKey : event.ctrlKey
      const isShortcutKey = event.key.toUpperCase() === SETTINGS_SHORTCUT_KEY
      if (!hasModifier || event.altKey || event.shiftKey || !isShortcutKey) return
      event.preventDefault()
      toggleByShortcut()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  // A page that changes takes the form of the draft away, and what it could not save with it; a
  // tab that waits for its Save button keeps its changes until the person leaves the agent.
  const blocker = useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (current.pathname === next.pathname) return false
      const isSaved = await new Promise<boolean>(flushAutosave)
      const isLeavingAgent = agentIdOf(next.params) !== agentIdOf(current.params)
      return !isSaved || (hasLiveDrafts && isLeavingAgent)
    },
    enableBeforeUnload: () => hasLiveDrafts || autosaveRef.current?.isSaved() === false,
    disabled: !isOpen,
    withResolver: true,
  })

  return (
    <AgentSettingsPanelContext
      value={{
        isOpen,
        opening,
        toggle,
        close,
        tab,
        showTab,
        keepWidth: () => setOpening((current) => (current === "byPage" ? "leftOpen" : current)),
        settle: (onSettled) => flushAutosave((isSaved) => onSettled(isSaved && !hasLiveDrafts)),
        liveDrafts,
        setLiveDraft,
        autosaveRef,
      }}
    >
      {children}
      <ConfirmDialog
        isOpen={isAskingToClose || blocker.status === "blocked"}
        onOpenChange={(isNowOpen) => {
          if (isNowOpen) return
          setIsAskingToClose(false)
          blocker.reset?.()
        }}
        title={<Trans>Unsaved changes</Trans>}
        description={
          <Trans>You have unsaved changes that will be lost. Do you want to discard them?</Trans>
        }
        confirmLabel={
          <Trans comment="Drops the changes of a form that are not saved">Discard</Trans>
        }
        isDestructive
        isPending={false}
        onConfirm={() => {
          // A page of the same agent may keep the form on screen: it goes back to the draft.
          autosaveRef.current?.discard()
          if (blocker.status === "blocked") blocker.proceed()
          else closeNow()
        }}
      />
    </AgentSettingsPanelContext>
  )
}
