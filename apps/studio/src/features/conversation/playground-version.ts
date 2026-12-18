import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"

/**
 * The settings revision the person chose to run in the playground, by agent id, for as long as
 * the tab lives. It is a store outside React because the chat sends a reply from inside
 * `@bayes-platform/chat`, which knows nothing of a revision: the app's API client reads the
 * choice here when it sends the reply (`chat.ts`), and the version select reads and writes it.
 */
const chosenRevisions = new Map<string, number>()
const listeners = new Set<() => void>()

/** The revision the person chose for an agent, or `undefined` while they chose none. */
export function chosenRevisionOf(agentId: string): number | undefined {
  return chosenRevisions.get(agentId)
}

/** Chooses the revision the playground of an agent runs from now on. */
export function chooseRevision(agentId: string, revision: number): void {
  chosenRevisions.set(agentId, revision)
  for (const listener of listeners) listener()
}

/**
 * Forgets the choice made for an agent: a new conversation starts on the agent's latest version,
 * whatever the conversation before it ran. Says whether there was a choice to forget.
 */
export function forgetChosenRevision(agentId: string): boolean {
  if (!chosenRevisions.delete(agentId)) return false
  for (const listener of listeners) listener()
  return true
}

/**
 * Forgets the choice made for an agent once its versions no longer hold it, such as a version
 * deleted since: what the app sends stays the version its select shows, and the API never
 * hears of a revision that is gone.
 */
export function keepChosenRevisionAmong(agentId: string, revisions: number[]): void {
  const chosen = chosenRevisions.get(agentId)
  if (chosen !== undefined && !revisions.includes(chosen)) forgetChosenRevision(agentId)
}

/** Forgets every choice, as a new tab does: the tests and the stories start from none. */
export function forgetChosenRevisions(): void {
  chosenRevisions.clear()
  for (const listener of listeners) listener()
}

/** Subscribes to the choices, for `useSyncExternalStore`. */
export function subscribeToChosenRevisions(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * The version the playground runs: the one the person chose while the list still holds it, else
 * the draft, else the newest saved version, as the API does when no revision is asked. `null`
 * while the list is empty.
 */
export function effectiveVersionOf(
  versions: AgentVersionOutputDto[],
  chosenRevision: number | undefined,
): AgentVersionOutputDto | null {
  return (
    versions.find((version) => version.revision === chosenRevision) ??
    versions.find((version) => version.isDraft) ??
    versions[0] ??
    null
  )
}
