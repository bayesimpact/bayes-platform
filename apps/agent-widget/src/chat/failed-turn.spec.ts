import type { AgentSessionMessageDto } from "@bayes-platform/api-contracts"
import { describe, expect, it } from "vitest"
import { failedTurn } from "./failed-turn"

describe("failedTurn", () => {
  const user: AgentSessionMessageDto = { id: "question", role: "user", content: "Hello" }
  const reply: AgentSessionMessageDto = {
    id: "answer",
    role: "assistant",
    content: "",
    status: "error",
  }

  it("offers the original text after a failure, even with tool results", () => {
    expect(failedTurn([user, reply, { id: "tool", role: "tool", content: "{}" }])).toEqual({
      user,
      reply,
    })
  })

  it("never retries a greeting, a successful answer or a previous turn", () => {
    expect(failedTurn([reply])).toBeNull()
    expect(failedTurn([user, { ...reply, status: "completed" }])).toBeNull()
    expect(failedTurn([user, reply, user])).toBeNull()
  })
})
