import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { DotGridLoader } from "./DotGridLoader"

/** The browser says whether the person asks for reduced motion. */
function askForReducedMotion(isAsked: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: isAsked && query === "(prefers-reduced-motion: reduce)",
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

describe("DotGridLoader", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("draws the star in a loop, and leaves no timer behind once gone", () => {
    vi.useFakeTimers()
    askForReducedMotion(false)
    const animate = vi.spyOn(Element.prototype, "animate")

    const { unmount } = render(<DotGridLoader />)
    expect(animate).toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(1)

    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it("shows the star still to a person who asks for reduced motion", () => {
    askForReducedMotion(true)
    const animate = vi.spyOn(Element.prototype, "animate")

    const { container } = render(<DotGridLoader />)

    expect(animate).not.toHaveBeenCalled()
    expect(container.querySelectorAll("svg > circle")).toHaveLength(9)
  })

  it("names the loader to a screen reader only when given a label", () => {
    askForReducedMotion(true)

    const { container, rerender } = render(<DotGridLoader />)
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true")

    rerender(<DotGridLoader label="Loading" />)
    expect(screen.getByRole("img", { name: "Loading" })).not.toHaveAttribute("aria-hidden")
  })
})
