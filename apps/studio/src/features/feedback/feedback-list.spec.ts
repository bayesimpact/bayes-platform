import { describe, expect, it } from "vitest"
import { buildMessageFeedback } from "@/test/factories/feedback.factory"
import { countFeedbackByRating, groupFeedbackByReply, keepFeedbackRating } from "./feedback-list"

describe("groupFeedbackByReply", () => {
  it("shows a reply once with every feedback on it, in the order of the first one", () => {
    const first = buildMessageFeedback({ agentMessageContent: "The first reply." })
    const second = buildMessageFeedback({ agentMessageContent: "The second reply." })
    const firstAgain = buildMessageFeedback({
      agentMessageId: first.agentMessageId,
      agentSessionId: first.agentSessionId,
      agentMessageContent: first.agentMessageContent,
      rating: "positive",
      content: "",
      traceUrl: "https://traces.example.org/sessions/1",
    })

    const replies = groupFeedbackByReply([first, second, firstAgain])

    expect(replies.map((reply) => reply.content)).toEqual(["The first reply.", "The second reply."])
    expect(replies[0]?.feedbacks).toEqual([first, firstAgain])
    // The trace of a reply is the one any of its feedbacks carries.
    expect(replies[0]?.traceUrl).toBe("https://traces.example.org/sessions/1")
    expect(replies[1]?.traceUrl).toBeUndefined()
  })
})

describe("the feedback kept by what it says", () => {
  const feedbacks = [
    buildMessageFeedback(),
    buildMessageFeedback({ rating: "positive", content: "" }),
    buildMessageFeedback(),
  ]

  it("is counted by what it says", () => {
    expect(countFeedbackByRating(feedbacks)).toEqual({ negative: 2, positive: 1 })
    expect(countFeedbackByRating([])).toEqual({ negative: 0, positive: 0 })
  })

  it("keeps the reported problems, the good answers, or all of it", () => {
    expect(keepFeedbackRating(feedbacks, "negative")).toHaveLength(2)
    expect(keepFeedbackRating(feedbacks, "positive")).toHaveLength(1)
    expect(keepFeedbackRating(feedbacks, undefined)).toBe(feedbacks)
  })
})
