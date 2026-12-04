import { isApplePlatform } from "@bayes-platform/frontend-lib"
import { Trans } from "@lingui/react/macro"
import { useBlocker, useNavigate, useSearch } from "@tanstack/react-router"
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import {
  AgentSettingsPanelContext,
  type AgentSettingsPanelState,
  type AutosaveHandle,
  type LiveSettingsDrafts,
} from "../agent-settings-panel-context"

/**
 * The key that opens and closes the settings, with the system's command key: ⌘J on an Apple
 * system, Ctrl+J elsewhere, the key that toggles a panel in a code editor. It is a letter on
 * purpose: a sign such as the period sits behind Shift on some keyboards, AZERTY among them, and
 * a shortcut on it fails there.
 */
export const SETTINGS_SHORTCUT_KEY = "J"

/** The agent a page belongs to, read from the params of its route: none outside an agent's pages. */
const agentIdOf = (params: object) => ("agentId" in params ? params.agentId : undefined)

export type AgentSettingsPanelProviderProps = {
  /**
   * Whether the panel shows when the agent's pages open, by itself: as its URL asks, or from a
   * wide window, where half of it beside the playground leaves the page room.
   */
  isInitiallyOpen?: boolean
  children: ReactNode
}

/**
 * Keeps the settings panel open or closed across the pages of an agent: a panel the person
 * opened on a new conversation is still there once their first message opened the conversation.
 * Its shortcut opens and closes it from anywhere on these pages, a field included.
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
  isInitiallyOpen = false,
  children,
}: AgentSettingsPanelProviderProps) {
  const navigate = useNavigate()
  const tab = useSearch({ strict: false, select: (search) => search.tab })
  const [isOpen, setIsOpen] = useState(isInitiallyOpen)
  // Until the person closes or opens the panel themself.
  const [isOpenedByItself, setIsOpenedByItself] = useState(isInitiallyOpen)
  const [liveDrafts, setLiveDrafts] = useState<LiveSettingsDrafts>({})
  const [isAskingToClose, setIsAskingToClose] = useState(false)
  const autosaveRef = useRef<AutosaveHandle | null>(null)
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
    setIsOpen(false)
    setIsOpenedByItself(false)
    setIsAskingToClose(false)
    setLiveDrafts({})
    // The URL names the tab of an open panel only: the panel opens again on its first tab.
    if (tab !== undefined) showTab(undefined)
  }
  const close = () => {
    if (!isOpen) return
    flushAutosave((isSaved) => (isSaved && !hasLiveDrafts ? closeNow() : setIsAskingToClose(true)))
  }
  const open = () => {
    setIsOpen(true)
    setIsOpenedByItself(false)
  }
  const toggle = () => (isOpen ? close() : open())
  const setLiveDraft: AgentSettingsPanelState["setLiveDraft"] = (key, draft) =>
    setLiveDrafts((drafts) => ({ ...drafts, [key]: draft }))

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
        isOpenedByItself,
        toggle,
        close,
        tab,
        showTab,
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
