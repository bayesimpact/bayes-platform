import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import type { ChatMessage } from "../chat-messages"
import { renderWithI18n } from "../test/render-with-i18n"
import { AssistantMessageView } from "./AssistantMessageView"

/** A reply of the agent, as the conversation holds it. */
function reply(overrides: Partial<ChatMessage>): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: "assistant",
    content: "The Pro plan covers several teams.",
    status: "completed",
    toolNames: [],
    toolResults: [],
    createdAt: null,
    failure: null,
    sources: [],
    resources: [],
    attachment: null,
    mcpApps: [],
    followUpQuestions: [],
    ...overrides,
  }
}

/** Renders a reply that is only read, so it needs no chat to send feedback with. */
function renderReply(
  message: ChatMessage,
  renderReplyActions?: (message: ChatMessage) => React.ReactNode,
) {
  return renderWithI18n(
    <AssistantMessageView
      conversation={{
        organizationId: crypto.randomUUID(),
        projectId: crypto.randomUUID(),
        agentId: crypto.randomUUID(),
        agentSessionId: crypto.randomUUID(),
      }}
      message={message}
      now={Date.now()}
      hasSourcesTool={false}
      appsHtml={{ htmls: [], isPending: false }}
      onAppMessage={() => {}}
      onOpenResource={() => {}}
      taskChecks={{ pending: [], clear: () => {}, statesOf: () => new Map(), toggle: () => {} }}
      followUpQuestions={[]}
      onFollowUpQuestion={() => {}}
      renderReplyActions={renderReplyActions}
      isReadOnly
    />,
  )
}

describe("the actions under a reply", () => {
  it("open with what the app adds, just before the copy button", () => {
    renderReply(reply({}), () => <button type="button">Version 2</button>)

    const added = screen.getByRole("button", { name: "Version 2" })
    const copy = screen.getByRole("button", { name: "Copy the reply" })
    expect(added.parentElement).toBe(copy.parentElement)
    expect(added.compareDocumentPosition(copy)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it("show what the app adds under a reply with nothing to copy", () => {
    renderReply(reply({ status: "error", content: "", failure: "ended" }), () => (
      <button type="button">Version 2</button>
    ))

    expect(screen.getByRole("button", { name: "Version 2" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Copy the reply" })).not.toBeInTheDocument()
  })

  it("stay out of a reply the app adds nothing to and that has nothing to copy", () => {
    const { container } = renderReply(
      reply({ status: "error", content: "", failure: "ended" }),
      () => null,
    )

    expect(container.querySelector('[data-slot="message-footer"]')).toBeNull()
  })
})
