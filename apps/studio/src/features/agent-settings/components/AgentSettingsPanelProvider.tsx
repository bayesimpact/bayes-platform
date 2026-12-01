import { isApplePlatform } from "@bayes-platform/frontend-lib"
import { type ReactNode, useEffect, useState } from "react"
import { AgentSettingsPanelContext } from "../agent-settings-panel-context"

/**
 * The key that opens and closes the settings, with the system's command key: ⌘J on an Apple
 * system, Ctrl+J elsewhere, the key that toggles a panel in a code editor. It is a letter on
 * purpose: a sign such as the period sits behind Shift on some keyboards, AZERTY among them, and
 * a shortcut on it fails there.
 */
export const SETTINGS_SHORTCUT_KEY = "J"

export type AgentSettingsPanelProviderProps = {
  /** Whether the panel shows when the agent's pages open, as its URL asks. */
  isInitiallyOpen?: boolean
  children: ReactNode
}

/**
 * Keeps the settings panel open or closed across the pages of an agent: a panel the person
 * opened on a new conversation is still there once their first message opened the conversation.
 * Its shortcut opens and closes it from anywhere on these pages, a field included.
 */
export function AgentSettingsPanelProvider({
  isInitiallyOpen = false,
  children,
}: AgentSettingsPanelProviderProps) {
  const [isOpen, setIsOpen] = useState(isInitiallyOpen)
  // The shortcut is a key of the window, which an effect subscribes to.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const hasModifier = isApplePlatform() ? event.metaKey : event.ctrlKey
      const isShortcutKey = event.key.toUpperCase() === SETTINGS_SHORTCUT_KEY
      if (!hasModifier || event.altKey || event.shiftKey || !isShortcutKey) return
      event.preventDefault()
      setIsOpen((wasOpen) => !wasOpen)
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])
  return (
    <AgentSettingsPanelContext
      value={{
        isOpen,
        toggle: () => setIsOpen((wasOpen) => !wasOpen),
        close: () => setIsOpen(false),
      }}
    >
      {children}
    </AgentSettingsPanelContext>
  )
}
