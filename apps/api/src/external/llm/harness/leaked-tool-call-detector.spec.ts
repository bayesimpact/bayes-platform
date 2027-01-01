import {
  LEAKED_BARE_CALL,
  LEAKED_FUNCTION_CALL,
  LEAKED_NAME_ONLY_CALL,
  LEAKED_PSEUDO_CALL,
  LONG_LOOKALIKE_BUDGET_MS,
  LONG_LOOKALIKES,
} from "./leaked-tool-call.fixtures"
import { findOpenPseudoToolCall, LeakedToolCallDetector } from "./leaked-tool-call-detector"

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

  it("extracts the tool name when a space follows the tag opener", () => {
    expect(names("Noté. <call: default_api:notify_operator severity:high/>")).toEqual([
      "notify_operator",
    ])
  })

  it("extracts the tool name after a repeated namespace", () => {
    expect(names("Noté. </default_api:default_api notify_operator>")).toEqual(["notify_operator"])
  })

  it.each(LONG_LOOKALIKES)("reads $shape in linear time", ({ text }) => {
    const startedAt = performance.now()
    expect(names(text)).toEqual([])
    expect(performance.now() - startedAt).toBeLessThan(LONG_LOOKALIKE_BUDGET_MS)
  })

  it("reads the name of a very long tag in linear time", () => {
    const text = `<call: ${"-".repeat(64_000)}>`
    const startedAt = performance.now()
    expect(names(text)).toEqual([])
    expect(performance.now() - startedAt).toBeLessThan(LONG_LOOKALIKE_BUDGET_MS)
  })
})

describe("findOpenPseudoToolCall", () => {
  it.each([
    { shape: "a tag with no namespace", before: "Noté. ", open: "<call:notify text:bonjour" },
    { shape: "a tag in capitals", before: "Noté. ", open: "<CALL:notify text:bonjour" },
    { shape: "a tag whose braces are closed", before: "Noté. ", open: "<call:notify{x:1}/" },
    { shape: "a namespace with its prefix", before: "Noté. ", open: "Lie:default_api:notify{x:1" },
    { shape: "a bare name before its first key", before: "Noté. ", open: "notify{" },
    { shape: "a bare name with a key", before: "Noté. ", open: "notify{x:1" },
    { shape: "a call after a closed one", before: "<call:a x/> b{x:1} ", open: "<call:notify x" },
    { shape: "a tag before an open brace", before: "Noté. ", open: "<call:a b{x:1" },
    { shape: "a brace before an open tag", before: "Noté. ", open: "a{x:1 <call:b" },
  ])("finds the start of $shape", ({ before, open }) => {
    expect(findOpenPseudoToolCall(before + open)).toBe(before.length)
  })

  it.each([
    "Voici ma réponse, sans balise.",
    "<call:notify x:1/> et la suite",
    "default_api:notify{x:1} et la suite",
    "notify{x:1} et la suite",
    "2 < 3 et {a, b",
  ])("finds nothing in %j", (text) => {
    expect(findOpenPseudoToolCall(text)).toBe(-1)
  })
})
