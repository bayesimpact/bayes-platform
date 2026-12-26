import { loggableErrorMessage, loggableErrorStack } from "./loggable-error"

describe("loggable errors", () => {
  // What Node says of a broken JSON: the message quotes the text.
  const parsingError = (() => {
    try {
      return JSON.parse("Ada lives in Paris")
    } catch (error) {
      return error as Error
    }
  })()

  it("logs the message and the stack of an error", () => {
    expect(loggableErrorMessage(parsingError)).toContain("Ada lives")
    expect(loggableErrorStack(parsingError)).toBe(parsingError.stack)
    expect(loggableErrorMessage("refused")).toBe("refused")
  })

  it("logs the kind and the frames alone for a counters-only conversation", () => {
    const conversation = { countersOnly: true }
    expect(loggableErrorMessage(parsingError, conversation)).toBe("SyntaxError")
    expect(loggableErrorMessage("Ada lives in Paris", conversation)).toBe("Error")
    const stack = loggableErrorStack(parsingError, conversation)
    expect(stack).toMatch(/^SyntaxError\n\s+at /)
    expect(stack).not.toContain("Ada lives")
    expect(loggableErrorStack("Ada lives in Paris", conversation)).toBe("Error")
  })
})
