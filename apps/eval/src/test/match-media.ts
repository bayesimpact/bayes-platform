import { vi } from "vitest"

/**
 * Gives the window the media queries a spec needs: each query matches when `matches` says so,
 * such as a window with room for the side panel, or a phone. Returns the spy, which
 * `vi.restoreAllMocks()` or its own `mockRestore()` takes back.
 */
export function mockMatchMedia(matches: (query: string) => boolean) {
  // Safe: the app and its shared packages read only `matches`, `media` and the change listeners
  // of the list.
  return vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: matches(query),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}
