import {
  LEAKED_BARE_CALL,
  LEAKED_FUNCTION_CALL,
  LEAKED_NAME_ONLY_CALL,
  LEAKED_PSEUDO_CALL,
} from "./leaked-tool-call.fixtures"
import { LeakedToolCallDetector } from "./leaked-tool-call-detector"

describe("LeakedToolCallDetector", () => {
  const detector = new LeakedToolCallDetector()
  const names = (text: string): string[] => detector.find(text).map((leakedCall) => leakedCall.name)

  it("extracts the tool name from the bracketed variant", () => {
    expect(names("Tout est noté. [concludeHandoff]")).toEqual(["concludeHandoff"])
  })

  it("extracts the tool name from the brace-argument variant", () => {
    const text =
      "Voici votre réponse.\n\n<call:default_api:notify_operator{severity:high," +
      "summary:Escalation requested by the user.,reference:ABC-123}/>"

    expect(names(text)).toEqual(["notify_operator"])
  })

  it("extracts the tool name from the attribute-style variant", () => {
    expect(names(LEAKED_PSEUDO_CALL)).toEqual(["mandatory_tool"])
  })

  it("extracts the tool name from the <function:> brace variant with no closing angle bracket", () => {
    const text = `Je vous invite à contacter votre conseiller.\n\n${LEAKED_FUNCTION_CALL}`
    expect(names(text)).toEqual(["mandatory_tool"])
  })

  it("extracts the tool name from the bare variant with no angle bracket", () => {
    expect(names(`Bonjour ! ${LEAKED_BARE_CALL}`)).toEqual(["mandatory_tool"])
  })

  it("extracts the tool name from the name-only variant", () => {
    expect(names(`Bonjour ! ${LEAKED_NAME_ONLY_CALL}`)).toEqual(["mandatory_tool"])
  })

  it("returns nothing for legitimate text, including angle brackets and markup", () => {
    expect(names("2 < 3 and <b>bold</b> and a call: to action")).toEqual([])
    expect(names("Voici ma réponse, sans balise.")).toEqual([])
  })

  it("deduplicates repeated leaks of the same tool", () => {
    const text = `${LEAKED_PSEUDO_CALL} then again ${LEAKED_PSEUDO_CALL}`
    expect(names(text)).toEqual(["mandatory_tool"])
  })
})
