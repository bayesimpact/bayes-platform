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

describe("useConversationPanel", () => {
  it("opens each resource once, beside the forms", () => {
    const { result } = renderHook(() => useConversationPanel(), { wrapper: Host })

    act(() => result.current.openForms())
    act(() => result.current.openResource(video))
    act(() => result.current.openResource(resource))
    act(() => result.current.openResource(video))

    expect(result.current.openedResources.map(({ url }) => url)).toEqual([video.url, resource.url])
    expect(result.current.isFormsOpen).toBe(true)
  })

  it("closes the forms alone", () => {
    const { result } = renderHook(() => useConversationPanel(), { wrapper: Host })
    act(() => result.current.openForms())
    act(() => result.current.openResource(resource))

    act(() => result.current.closeForms())

    expect(result.current.isFormsOpen).toBe(false)
    expect(result.current.openedResources).toEqual([resource])
  })

  it("closes one resource only", () => {
    const { result } = renderHook(() => useConversationPanel(), { wrapper: Host })
    act(() => result.current.openResource(video))
    act(() => result.current.openResource(resource))

    act(() => result.current.closeResource(video.url))

    expect(result.current.openedResources).toEqual([resource])
  })
})
