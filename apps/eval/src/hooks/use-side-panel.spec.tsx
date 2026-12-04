import { act, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useSidePanel } from "./use-side-panel"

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

afterEach(() => vi.restoreAllMocks())

describe("useSidePanel", () => {
  it("shows the panel from the start where the window has room, without the focus", () => {
    mockRoom(true)
    const { result } = renderHook(() => useSidePanel("eval.testPanelOpen"))

    expect(result.current.isOpen).toBe(true)
    expect(result.current.takesFocus).toBe(false)
  })

  it("keeps the person's choice on this device, whatever the window's width", () => {
    mockRoom(true)
    const { result, unmount } = renderHook(() => useSidePanel("eval.testPanelOpen"))
    act(() => result.current.close())
    expect(window.localStorage.getItem("eval.testPanelOpen")).toBe("false")
    unmount()

    const { result: next } = renderHook(() => useSidePanel("eval.testPanelOpen"))
    expect(next.current.isOpen).toBe(false)
    act(() => next.current.toggle())
    expect(next.current).toMatchObject({ isOpen: true, takesFocus: true })
  })

  // There the panel covers the page, which gives it the focus all the same (`SidePanel`).
  it("shows a panel left open on a narrow window too, as one not opened here", () => {
    mockRoom(false)
    window.localStorage.setItem("eval.testPanelOpen", "true")
    const { result } = renderHook(() => useSidePanel("eval.testPanelOpen"))

    expect(result.current).toMatchObject({ isOpen: true, takesFocus: false })
  })
})
