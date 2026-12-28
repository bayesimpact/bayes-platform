import { cleanFollowUpQuestions, FOLLOW_UP_QUESTION_MAX_LENGTH } from "./follow-up-questions"

describe("cleanFollowUpQuestions", () => {
  it("trims, drops empty and duplicate questions, and keeps the order", () => {
    expect(
      cleanFollowUpQuestions(["  What is a deductible? ", "", "what is a deductible?", "Next?"], 4),
    ).toEqual(["What is a deductible?", "Next?"])
  })

  it("drops questions too long for a chip", () => {
    const tooLong = "a".repeat(FOLLOW_UP_QUESTION_MAX_LENGTH + 1)
    expect(cleanFollowUpQuestions([tooLong, "Short?"], 4)).toEqual(["Short?"])
  })

  it("keeps no more questions than the maximum", () => {
    expect(cleanFollowUpQuestions(["One?", "Two?", "Three?"], 2)).toEqual(["One?", "Two?"])
  })
})
