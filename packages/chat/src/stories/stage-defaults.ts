import type { CitedPassages } from "../hooks/use-cited-passages"
import type { TaskChecks } from "../hooks/use-task-checks"
import type { AppsHtml } from "../mcp-apps"

// What a message's story gives its component before `MessageStage` replaces it with the hooks'
// own: the props must be set for the types, and the stage renders the live ones.

/** No passage quoted, and nothing to jump to. */
export const idleCitedPassages: CitedPassages = {
  foundKeys: [],
  numbered: [],
  nextNumber: 1,
  jumpedKey: null,
  unfoldedIds: [],
  showPassage: () => {},
  showChip: () => {},
  showChipAt: () => {},
}

/** No task ticked. */
export const idleTaskChecks: TaskChecks = {
  pending: [],
  clear: () => {},
  statesOf: () => new Map(),
  toggle: () => {},
}

/** The HTML of no app, already loaded. */
export const noAppsHtml: AppsHtml = { htmls: [], isPending: false }

/** The props a story hides from its controls: objects of hooks, which the stage builds. */
export const stageArgTypes = {
  citedPassages: { table: { disable: true } },
  taskChecks: { table: { disable: true } },
} as const
