import {
  MessageScroller,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@bayes-platform/app-ui/components/message-scroller"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import type { ChatMessage } from "../chat-messages"
import { renderWithI18n } from "../test/render-with-i18n"
import { MessageNavigator } from "./MessageNavigator"

function message(role: ChatMessage["role"], content: string): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role,
    content,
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
  }
}

const PRICING = message("user", "What does the Pro plan cover?")
const SUPPORT = message("user", "How do I reach support?")
const CONVERSATION = [
  PRICING,
  message("assistant", "It covers unlimited teams."),
  SUPPORT,
  message("assistant", "Write to the support team."),
]

/** The navigator beside the scroller of its conversation, as the view of a conversation holds it. */
function renderNavigator(messages: ChatMessage[]) {
  return renderWithI18n(
    <MessageScrollerProvider autoScroll>
      <MessageScroller>
        <MessageScrollerViewport>
          <MessageScrollerContent>
            {messages.map((shown) => (
              <MessageScrollerItem
                key={shown.id}
                messageId={shown.id}
                scrollAnchor={shown.role === "user"}
              >
                {shown.content}
              </MessageScrollerItem>
            ))}
          </MessageScrollerContent>
        </MessageScrollerViewport>
      </MessageScroller>
      <MessageNavigator messages={messages} />
    </MessageScrollerProvider>,
  )
}

async function openNavigator() {
  await userEvent.click(screen.getByRole("button", { name: "Jump to a message" }))
  // The library names its list itself: the heading of the group names it for the person.
  return screen.findByRole("listbox")
}

describe("MessageNavigator", () => {
  it("shows no button while the person sent a single message", () => {
    renderNavigator(CONVERSATION.slice(0, 2))

    expect(screen.queryByRole("button", { name: "Jump to a message" })).toBeNull()
  })

  it("lists the person's messages, and none of the replies", async () => {
    renderNavigator(CONVERSATION)

    const list = await openNavigator()

    expect(within(list).getAllByRole("option")).toHaveLength(2)
    expect(within(list).getByRole("option", { name: PRICING.content })).toBeInTheDocument()
    expect(within(list).getByRole("option", { name: SUPPORT.content })).toBeInTheDocument()
  })

  it("keeps the messages that hold the search, and says when none does", async () => {
    renderNavigator(CONVERSATION)
    const list = await openNavigator()
    const search = screen.getByPlaceholderText("Search questions…")

    await userEvent.type(search, "support")
    expect(within(list).getAllByRole("option")).toHaveLength(1)
    expect(within(list).getByRole("option", { name: SUPPORT.content })).toBeInTheDocument()

    await userEvent.type(search, " desk")
    expect(within(list).queryByRole("option")).toBeNull()
    expect(screen.getByText("No matching question")).toBeInTheDocument()
  })

  it("marks the message the conversation shows", async () => {
    renderNavigator(CONVERSATION)
    // The tests' DOM lays nothing out: the first message is above the top, the second below it.
    vi.spyOn(screen.getByText(PRICING.content), "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, -200, 600, 80),
    )
    vi.spyOn(screen.getByText(SUPPORT.content), "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 300, 600, 80),
    )

    const list = await openNavigator()

    await waitFor(() =>
      expect(within(list).getByRole("option", { name: PRICING.content })).toHaveAttribute(
        "aria-current",
        "true",
      ),
    )
    expect(within(list).getByRole("option", { name: SUPPORT.content })).not.toHaveAttribute(
      "aria-current",
    )
  })

  it("scrolls the conversation to the message the person picks, then closes", async () => {
    renderNavigator(CONVERSATION)
    const viewport = screen.getByRole("region", { name: "Messages" })
    // The tests' DOM lays nothing out: the second message of the person sits 400 px down.
    const supportItem = screen.getByText(SUPPORT.content)
    vi.spyOn(supportItem, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 400, 600, 80))
    const scrollTo = vi.spyOn(viewport, "scrollTo")
    const list = await openNavigator()

    await userEvent.click(within(list).getByRole("option", { name: SUPPORT.content }))

    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull())
    expect(scrollTo).toHaveBeenCalledWith({ top: 400, behavior: "auto" })
  })
})
