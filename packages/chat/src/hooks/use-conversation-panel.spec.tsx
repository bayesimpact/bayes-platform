import { act, renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { useConversationPanel } from "./use-conversation-panel"

const resource = {
  kind: "page",
  title: "Plan comparison",
  description: null,
  url: "https://example.org/plans",
} as const

describe("useConversationPanel", () => {
  it("opens the forms, which their button closes again", () => {
    const { result } = renderHook(() => useConversationPanel(false))

    act(() => result.current.toggleForms())
    expect(result.current.isFormsOpen).toBe(true)

    act(() => result.current.toggleForms())
    expect(result.current.isFormsOpen).toBe(false)
  })

  it("shows one panel at a time: a resource replaces the forms", () => {
    const { result } = renderHook(() => useConversationPanel(false))

    act(() => result.current.toggleForms())
    act(() => result.current.openResource(resource))
    expect(result.current.openedResource).toEqual(resource)
    expect(result.current.isFormsOpen).toBe(false)

    act(() => result.current.toggleForms())
    expect(result.current.isFormsOpen).toBe(true)
    expect(result.current.openedResource).toBeNull()
  })

  it("closes the forms when the panel of the owner opens, and leaves none when it closes", () => {
    const { result, rerender } = renderHook(
      (isOwnerPanelOpen: boolean) => useConversationPanel(isOwnerPanelOpen),
      { initialProps: false },
    )
    act(() => result.current.toggleForms())
    expect(result.current.isFormsOpen).toBe(true)

    rerender(true)
    expect(result.current.isFormsOpen).toBe(false)

    rerender(false)
    expect(result.current.isFormsOpen).toBe(false)
    expect(result.current.openedResource).toBeNull()
  })

  it("closes a resource when the panel of the owner opens, and leaves none when it closes", () => {
    const { result, rerender } = renderHook(
      (isOwnerPanelOpen: boolean) => useConversationPanel(isOwnerPanelOpen),
      { initialProps: false },
    )
    act(() => result.current.openResource(resource))
    expect(result.current.openedResource).toEqual(resource)

    rerender(true)
    expect(result.current.openedResource).toBeNull()

    rerender(false)
    expect(result.current.openedResource).toBeNull()
  })

  it("opens the panel of the chat again once the one of the owner is closed", () => {
    const { result, rerender } = renderHook(
      (isOwnerPanelOpen: boolean) => useConversationPanel(isOwnerPanelOpen),
      { initialProps: true },
    )
    rerender(false)

    act(() => result.current.toggleForms())
    expect(result.current.isFormsOpen).toBe(true)
  })
})
