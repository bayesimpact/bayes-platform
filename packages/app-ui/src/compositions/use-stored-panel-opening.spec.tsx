import { useStoredPanelOpening } from "@bayes-platform/app-ui/compositions/use-stored-panel-opening"
import { act, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const STORAGE_KEY = "test.panelOpen"
const ROOM_QUERY = "(min-width: 64rem)"

/** A window with room for the panel beside the page, or without. */
function mockRoom(hasRoom: boolean) {
  // Safe: the hook reads only `matches` and the change listeners of the list.
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: hasRoom,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

/**
 * A window whose room changes as a person resizes it: returns what resizes it, which tells the
 * query's change listeners, as the browser does.
 */
function mockResizableRoom(hasRoom: boolean) {
  const room = { hasRoom }
  const listeners = new Set<() => void>()
  // Safe: the hook reads only `matches` and the change listeners of the list.
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        get matches() {
          return room.hasRoom
        },
        media: query,
        addEventListener: (_type: string, listener: () => void) => {
          listeners.add(listener)
        },
        removeEventListener: (_type: string, listener: () => void) => {
          listeners.delete(listener)
        },
      }) as unknown as MediaQueryList,
  )
  return (nextHasRoom: boolean) =>
    act(() => {
      room.hasRoom = nextHasRoom
      for (const listener of listeners) listener()
    })
}

afterEach(() => vi.restoreAllMocks())

describe("useStoredPanelOpening", () => {
  it("follows the choice this device keeps, whatever the window's width, without the focus", () => {
    mockRoom(true)
    window.localStorage.setItem(STORAGE_KEY, "false")
    const { result, unmount } = renderHook(() =>
      useStoredPanelOpening({ storageKey: STORAGE_KEY, roomQuery: ROOM_QUERY }),
    )
    expect(result.current.isOpen).toBe(false)
    unmount()

    mockRoom(false)
    window.localStorage.setItem(STORAGE_KEY, "true")
    const { result: next } = renderHook(() =>
      useStoredPanelOpening({ storageKey: STORAGE_KEY, roomQuery: ROOM_QUERY }),
    )
    expect(next.current).toMatchObject({ isOpen: true, takesFocus: false })
  })

  it("opens by itself where the window has room and nothing is stored, without the focus", () => {
    mockRoom(true)
    const { result } = renderHook(() =>
      useStoredPanelOpening({ storageKey: STORAGE_KEY, roomQuery: ROOM_QUERY }),
    )
    expect(result.current).toMatchObject({ isOpen: true, takesFocus: false })
  })

  it("stays closed with nothing stored where the window has no room, or the page gives no room", () => {
    mockRoom(false)
    const { result } = renderHook(() =>
      useStoredPanelOpening({ storageKey: STORAGE_KEY, roomQuery: ROOM_QUERY }),
    )
    expect(result.current.isOpen).toBe(false)

    mockRoom(true)
    const { result: withoutRoom } = renderHook(() =>
      useStoredPanelOpening({ storageKey: STORAGE_KEY }),
    )
    expect(withoutRoom.current.isOpen).toBe(false)
  })

  it("follows the window while nobody chose: closes as it narrows, opens again as it widens", () => {
    const resize = mockResizableRoom(true)
    const { result } = renderHook(() =>
      useStoredPanelOpening({ storageKey: STORAGE_KEY, roomQuery: ROOM_QUERY }),
    )
    expect(result.current.isOpen).toBe(true)

    resize(false)
    expect(result.current.isOpen).toBe(false)

    resize(true)
    expect(result.current).toMatchObject({ isOpen: true, takesFocus: false })
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it("stays closed once the person closes it, as the window narrows then widens", () => {
    const resize = mockResizableRoom(true)
    const { result } = renderHook(() =>
      useStoredPanelOpening({ storageKey: STORAGE_KEY, roomQuery: ROOM_QUERY }),
    )
    act(() => result.current.close())

    resize(false)
    resize(true)
    expect(result.current.isOpen).toBe(false)
  })

  it("stores the person's opening, which takes the focus", () => {
    mockRoom(false)
    const { result } = renderHook(() =>
      useStoredPanelOpening({ storageKey: STORAGE_KEY, roomQuery: ROOM_QUERY }),
    )
    act(() => result.current.open())
    expect(result.current).toMatchObject({ isOpen: true, takesFocus: true })
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("true")
  })

  it("stores the person's closing, which holds where the window has room", () => {
    mockRoom(true)
    const { result } = renderHook(() =>
      useStoredPanelOpening({ storageKey: STORAGE_KEY, roomQuery: ROOM_QUERY }),
    )
    act(() => result.current.close())
    expect(result.current).toMatchObject({ isOpen: false, takesFocus: false })
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("false")
  })

  it("keeps the stored choice when a panel that does not show is closed", () => {
    window.localStorage.setItem(STORAGE_KEY, "true")
    const { result } = renderHook(() =>
      useStoredPanelOpening({ storageKey: STORAGE_KEY, isReady: true, hasContent: false }),
    )
    act(() => result.current.close())
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("true")
  })

  it("opens nothing by itself before the page is ready, then decides once", () => {
    window.localStorage.setItem(STORAGE_KEY, "true")
    const { result, rerender } = renderHook(
      (props: { isReady: boolean; hasContent: boolean }) =>
        useStoredPanelOpening({ storageKey: STORAGE_KEY, ...props }),
      { initialProps: { isReady: false, hasContent: false } },
    )
    expect(result.current.isOpen).toBe(false)

    rerender({ isReady: true, hasContent: true })
    expect(result.current).toMatchObject({ isOpen: true, takesFocus: false })

    // The page's content that goes afterwards leaves the panel where it is.
    rerender({ isReady: true, hasContent: false })
    expect(result.current.isOpen).toBe(true)
  })

  it("opens nothing by itself on a page with nothing to show when it was ready, even later", () => {
    window.localStorage.setItem(STORAGE_KEY, "true")
    const { result, rerender } = renderHook(
      (props: { hasContent: boolean }) =>
        useStoredPanelOpening({ storageKey: STORAGE_KEY, isReady: true, ...props }),
      { initialProps: { hasContent: false } },
    )
    expect(result.current.isOpen).toBe(false)

    rerender({ hasContent: true })
    expect(result.current.isOpen).toBe(false)
  })

  it("lets the person open the panel before the page is ready", () => {
    const { result } = renderHook(() =>
      useStoredPanelOpening({ storageKey: STORAGE_KEY, isReady: false }),
    )
    act(() => result.current.open())
    expect(result.current).toMatchObject({ isOpen: true, takesFocus: true })
  })
})
