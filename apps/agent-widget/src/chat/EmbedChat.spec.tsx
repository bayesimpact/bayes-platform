// @vitest-environment happy-dom
import type { AgentSessionMessageDto } from "@bayes-platform/api-contracts"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { emptyConversation, greetingConversation, shortConversation } from "./chat.factory"
import { EmbedChat } from "./EmbedChat"

const suggestions = ["Write to the team", "What do you do?"]

describe("EmbedChat suggestions", () => {
  let container: HTMLElement
  let root: Root

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
    container = document.body.appendChild(document.createElement("div"))
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  })

  function renderChat(messages: AgentSessionMessageDto[]) {
    const onSendMessage = vi.fn()
    act(() =>
      root.render(
        <EmbedChat
          messages={messages}
          suggestions={suggestions}
          isStreaming={false}
          onSendMessage={onSendMessage}
        />,
      ),
    )
    const chips = Array.from(container.querySelectorAll<HTMLButtonElement>("ul button"))
    return { chips, onSendMessage }
  }

  it("shows them under the greeting, and a click sends the text", () => {
    const { chips, onSendMessage } = renderChat(greetingConversation)
    expect(chips.map((chip) => chip.textContent)).toEqual(suggestions)

    act(() => chips[0]?.click())
    expect(onSendMessage).toHaveBeenCalledExactlyOnceWith("Write to the team")
  })

  it("shows them when the agent has no greeting", () => {
    expect(renderChat(emptyConversation).chips).toHaveLength(2)
  })

  it("hides them once the visitor wrote, as in a restored conversation", () => {
    expect(renderChat(shortConversation).chips).toHaveLength(0)
  })
})
