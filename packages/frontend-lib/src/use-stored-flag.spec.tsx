import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useStoredFlag } from "./use-stored-flag"

/** A panel the person opens and closes, open unless they closed it. */
function Panel() {
  const [isOpen, storeIsOpen] = useStoredFlag("test.panelOpen")
  return (
    <div>
      <p>{isOpen === null ? "Never chosen" : isOpen ? "Open" : "Closed"}</p>
      <button type="button" onClick={() => storeIsOpen(!(isOpen ?? true))}>
        Toggle
      </button>
    </div>
  )
}

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe("useStoredFlag", () => {
  it("starts with no choice, then keeps the person's for the next render of the page", () => {
    const { unmount } = render(<Panel />)
    expect(screen.getByText("Never chosen")).toBeDefined()

    fireEvent.click(screen.getByRole("button", { name: "Toggle" }))
    expect(screen.getByText("Closed")).toBeDefined()
    unmount()

    render(<Panel />)
    expect(screen.getByText("Closed")).toBeDefined()
    fireEvent.click(screen.getByRole("button", { name: "Toggle" }))
    expect(window.localStorage.getItem("test.panelOpen")).toBe("true")
  })

  it("reads a value it did not write as no choice", () => {
    window.localStorage.setItem("test.panelOpen", "maybe")
    render(<Panel />)
    expect(screen.getByText("Never chosen")).toBeDefined()
  })

  it("keeps the choice for the page alone where the storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Blocked")
    })
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Blocked")
    })
    render(<Panel />)
    expect(screen.getByText("Never chosen")).toBeDefined()
    fireEvent.click(screen.getByRole("button", { name: "Toggle" }))
    expect(screen.getByText("Closed")).toBeDefined()
  })
})
