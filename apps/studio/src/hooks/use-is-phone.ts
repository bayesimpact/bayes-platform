import { useMediaQuery } from "@bayes-platform/frontend-lib"

/**
 * Whether the window is under Tailwind's `sm`: below it, the top bar has no room for the page's
 * actions, which the shell lists in a menu, one per line.
 */
export function useIsPhone(): boolean {
  return useMediaQuery("(max-width: 39.99rem)")
}
