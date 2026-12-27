import { describe, expect, it } from "vitest"
import {
  MAX_SUGGESTION_LENGTH,
  MAX_SUGGESTIONS,
  readSuggestions,
  suggestionsQuery,
} from "./suggestions"

describe("readSuggestions", () => {
  it("gives nothing without the parameter", () => {
    expect(readSuggestions("")).toEqual([])
    expect(readSuggestions("?embedToken=abc&locale=fr")).toEqual([])
  })

  it("reads each repeated parameter, in order", () => {
    expect(
      readSuggestions(
        "?suggestion=Nous%20%C3%A9crire&locale=fr&suggestion=Que%20faites-vous%20%3F",
      ),
    ).toEqual(["Nous écrire", "Que faites-vous ?"])
  })

  it("trims the texts and leaves out empty ones and duplicates", () => {
    expect(
      readSuggestions(
        "?suggestion=%20Contact%20us%20&suggestion=&suggestion=%20&suggestion=Contact+us",
      ),
    ).toEqual(["Contact us"])
  })

  it("keeps the first ones, up to the maximum", () => {
    const search = Array.from({ length: 6 }, (_, index) => `suggestion=Question ${index + 1}`)
    expect(readSuggestions(`?${search.join("&")}`)).toEqual([
      "Question 1",
      "Question 2",
      "Question 3",
      "Question 4",
    ])
    expect(MAX_SUGGESTIONS).toBe(4)
  })

  it("cuts a long text without splitting a character", () => {
    const [text] = readSuggestions(`?suggestion=${encodeURIComponent("👋".repeat(100))}`)
    expect(text).toBe("👋".repeat(MAX_SUGGESTION_LENGTH))
    expect(MAX_SUGGESTION_LENGTH).toBe(80)
  })

  it("keeps markup as plain text", () => {
    expect(readSuggestions("?suggestion=%3Cb%3EHi%3C%2Fb%3E")).toEqual(["<b>Hi</b>"])
  })
})

describe("suggestionsQuery", () => {
  it("adds nothing to the URL without suggestions", () => {
    expect(suggestionsQuery(null)).toBe("")
    expect(suggestionsQuery(" | ")).toBe("")
  })

  it("writes one parameter per suggestion, which the chat page reads back", () => {
    const query = suggestionsQuery("Write to the team | Prices & plans = 100% clear?\n | #1")
    expect(query.match(/&suggestion=/g)).toHaveLength(3)
    expect(readSuggestions(`?embedToken=abc${query}`)).toEqual([
      "Write to the team",
      "Prices & plans = 100% clear?",
      "#1",
    ])
  })
})
