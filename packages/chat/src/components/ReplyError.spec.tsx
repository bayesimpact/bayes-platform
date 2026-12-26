import { i18n } from "@lingui/core"
import { screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import type { ChatMessage, ReplyFailure } from "../chat-messages"
import { renderWithI18n } from "../test/render-with-i18n"
import { ReplyError } from "./ReplyError"

/** A reply of the agent that failed, as the conversation holds it. */
function failedReply(overrides: Partial<ChatMessage>): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: "assistant",
    content: "",
    status: "error",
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

afterEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} })
})

describe("ReplyError", () => {
  const reasons: Array<[ReplyFailure, string]> = [
    ["unreachable", "The app could not reach the agent"],
    ["contract", "A new version of the app is available"],
    ["upload", "The file could not be uploaded. Try again."],
    ["ended", "The reply stopped before it finished."],
    [
      "expired",
      "This conversation has expired and its messages were erased. Start a new one to continue.",
    ],
  ]

  it.each(reasons)("says why a reply failed with %s", (failure, reason) => {
    renderWithI18n(<ReplyError message={failedReply({ failure })} />)

    expect(screen.getByRole("alert")).toHaveTextContent("The agent could not answer.")
    expect(screen.getByText(reason)).toBeInTheDocument()
  })

  it("shows the server's reason when the app did not fail the reply itself", () => {
    renderWithI18n(<ReplyError message={failedReply({ content: "The model is overloaded." })} />)

    expect(screen.getByText("The model is overloaded.")).toBeInTheDocument()
  })

  it("shows the app's texts in the language of the person", () => {
    i18n.loadAndActivate({
      locale: "fr",
      messages: { "test.agentUnreachable": "L'application n'a pas joint l'agent" },
    })
    renderWithI18n(<ReplyError message={failedReply({ failure: "unreachable" })} />)

    expect(screen.getByText("L'application n'a pas joint l'agent")).toBeInTheDocument()
    expect(screen.queryByText("The app could not reach the agent")).not.toBeInTheDocument()
  })
})
