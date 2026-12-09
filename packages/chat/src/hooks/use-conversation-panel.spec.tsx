import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import { act, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it } from "vitest"
import { useConversationPanel } from "./use-conversation-panel"

const resource = {
  kind: "page",
  title: "Plan comparison",
  description: null,
  url: "https://example.org/plans",
} as const

const video = {
  kind: "video",
  title: "How to change your plan",
  description: null,
  url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
  videoId: "aqz-KE-bpKQ",
} as const

function Host({ children }: { children: ReactNode }) {
  return <SidePanelHostProvider>{children}</SidePanelHostProvider>
}

describe("useConversationPanel under a side panel host", () => {
  it("opens each resource once, beside the forms, under a host", () => {
    const { result } = renderHook(() => useConversationPanel(false), { wrapper: Host })

    act(() => result.current.toggleForms())
    act(() => result.current.openResource(video))
    act(() => result.current.openResource(resource))
    act(() => result.current.openResource(video))

    expect(result.current.hasHost).toBe(true)
    expect(result.current.openedResources.map(({ url }) => url)).toEqual([video.url, resource.url])
    expect(result.current.isFormsOpen).toBe(true)
  })

  it("keeps the chat's panels open when the owner's opens, under a host", () => {
    const { result, rerender } = renderHook(
      (isOwnerPanelOpen: boolean) => useConversationPanel(isOwnerPanelOpen),
      { initialProps: false, wrapper: Host },
    )
    act(() => result.current.toggleForms())
    act(() => result.current.openResource(resource))

    rerender(true)

    expect(result.current.isFormsOpen).toBe(true)
    expect(result.current.openedResources).toEqual([resource])
  })

  it("closes one resource only", () => {
    const { result } = renderHook(() => useConversationPanel(false), { wrapper: Host })
    act(() => result.current.openResource(video))
    act(() => result.current.openResource(resource))

    act(() => result.current.closeResource(video.url))

    expect(result.current.openedResources).toEqual([resource])
  })
})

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
    expect(result.current.openedResources).toEqual([resource])
    expect(result.current.isFormsOpen).toBe(false)

    act(() => result.current.toggleForms())
    expect(result.current.isFormsOpen).toBe(true)
    expect(result.current.openedResources).toEqual([])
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
    expect(result.current.openedResources).toEqual([])
  })

  it("closes a resource when the panel of the owner opens, and leaves none when it closes", () => {
    const { result, rerender } = renderHook(
      (isOwnerPanelOpen: boolean) => useConversationPanel(isOwnerPanelOpen),
      { initialProps: false },
    )
    act(() => result.current.openResource(resource))
    expect(result.current.openedResources).toEqual([resource])

    rerender(true)
    expect(result.current.openedResources).toEqual([])

    rerender(false)
    expect(result.current.openedResources).toEqual([])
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
