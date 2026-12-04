import { useState } from "react"

function readFlag(storageKey: string): boolean | null {
  try {
    const stored = window.localStorage.getItem(storageKey)
    return stored === "true" ? true : stored === "false" ? false : null
  } catch {
    // Storage can be blocked: the caller then starts from its default.
    return null
  }
}

function storeFlag(storageKey: string, value: boolean): void {
  try {
    window.localStorage.setItem(storageKey, String(value))
  } catch {
    // Storage can be blocked: the value then lasts until the next reload.
  }
}

/**
 * A yes or no the person chose, such as whether a sidebar or a panel is open, kept on this
 * device so it survives a reload. It is `null` until they chose: the caller then picks its
 * default, which the hook keeps no trace of. The key is read once: a caller whose key changes
 * mounts the hook again, with a React `key`.
 */
export function useStoredFlag(storageKey: string) {
  const [flag, setFlag] = useState(() => readFlag(storageKey))
  const store = (value: boolean) => {
    setFlag(value)
    storeFlag(storageKey, value)
  }
  return [flag, store] as const
}
