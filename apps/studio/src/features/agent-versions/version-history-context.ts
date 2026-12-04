import { createContext, use } from "react"

/** What a page of an agent does with the history of the agent's versions. */
export type VersionHistory = {
  /** Opens the history, on a revision when one is given, else on the newest version. */
  show: (revision?: number) => void
}

export const VersionHistoryContext = createContext<VersionHistory | null>(null)

/** The history of the versions of the agent on screen, which the agent's frame provides. */
export function useVersionHistory(): VersionHistory {
  const history = use(VersionHistoryContext)
  if (!history) throw new Error("useVersionHistory needs a VersionHistoryProvider above it")
  return history
}
