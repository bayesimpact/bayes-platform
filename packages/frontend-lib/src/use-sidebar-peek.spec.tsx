import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useSidebarPeek } from "./use-sidebar-peek"

/** A hidden sidebar and its button: both keep the sidebar in view while the pointer is on them. */
function Frame() {
  const sidebarPeek = useSidebarPeek()
  return (
    <div>
      <button type="button" onClick={sidebarPeek.stopPeeking} {...sidebarPeek.peekHandlers}>
        Show the sidebar
      </button>
      <nav aria-label="Sidebar" {...sidebarPeek.peekHandlers}>
        {sidebarPeek.isPeeking ? "Peeking" : "Hidden"}
      </nav>
    </div>
  )
}

const button = () => screen.getByRole("button", { name: "Show the sidebar" })
const sidebar = () => screen.getByRole("navigation", { name: "Sidebar" })

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("useSidebarPeek", () => {
  it("peeks while the pointer rests on the button, and hides a moment after it left", () => {
    vi.useFakeTimers()
    render(<Frame />)

    fireEvent.pointerEnter(button(), { pointerType: "mouse" })
    expect(sidebar().textContent).toBe("Peeking")

    fireEvent.pointerLeave(button(), { pointerType: "mouse" })
    expect(sidebar().textContent).toBe("Peeking")
    act(() => vi.advanceTimersByTime(300))
    expect(sidebar().textContent).toBe("Hidden")
  })

  it("stays while the pointer crosses from the button to the sidebar", () => {
    vi.useFakeTimers()
    render(<Frame />)

    fireEvent.pointerEnter(button(), { pointerType: "mouse" })
    fireEvent.pointerLeave(button(), { pointerType: "mouse" })
    fireEvent.pointerEnter(sidebar(), { pointerType: "mouse" })
    act(() => vi.advanceTimersByTime(1000))

    expect(sidebar().textContent).toBe("Peeking")
  })

  it("never peeks on a touch", () => {
    render(<Frame />)

    fireEvent.pointerEnter(button(), { pointerType: "touch" })

    expect(sidebar().textContent).toBe("Hidden")
  })

  it("stops at once when asked, as a click on the button does", () => {
    render(<Frame />)

    fireEvent.pointerEnter(button(), { pointerType: "mouse" })
    fireEvent.click(button())

    expect(sidebar().textContent).toBe("Hidden")
  })
})
