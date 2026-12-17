import { describe, expect, it } from "vitest"
import { ASK_MAX_LENGTH, parseAskMessage } from "./ask"

describe("parseAskMessage", () => {
  it("returns the trimmed question", () => {
    expect(parseAskMessage({ type: "agent-studio:ask", text: "  What are your hours?\n" })).toBe(
      "What are your hours?",
    )
  })

  it("cuts a long question", () => {
    const question = parseAskMessage({ type: "agent-studio:ask", text: "a".repeat(5000) })
    expect(question).toHaveLength(ASK_MAX_LENGTH)
  })

  it("ignores other messages and empty text", () => {
    expect(parseAskMessage(null)).toBeNull()
    expect(parseAskMessage("agent-studio:ask")).toBeNull()
    expect(parseAskMessage({ type: "agent-studio:reset-session", text: "Hello" })).toBeNull()
    expect(parseAskMessage({ type: "agent-studio:ask", text: 42 })).toBeNull()
    expect(parseAskMessage({ type: "agent-studio:ask", text: "   " })).toBeNull()
  })
})
