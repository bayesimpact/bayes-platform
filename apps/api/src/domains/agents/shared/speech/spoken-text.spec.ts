import { SPOKEN_TEXT_MAX_CHARS, toLanguageCode, toSpokenText } from "./spoken-text"

describe("toLanguageCode", () => {
  it.each([
    ["fr-FR", "fr"],
    ["en", "en"],
    ["PT_br", "pt"],
  ])("gives the language of %s", (languageTag, expected) => {
    expect(toLanguageCode(languageTag)).toBe(expected)
  })
})

describe("toSpokenText", () => {
  it("drops the Markdown marks and keeps the words", () => {
    const markdown = [
      "## Plans",
      "",
      "The **Team** plan suits *five* people. See [the pricing page](https://example.com).",
      "",
      "- Support by `email`",
      "1. Product updates",
      "> A note",
    ].join("\n")

    expect(toSpokenText(markdown)).toBe(
      [
        "Plans",
        "The Team plan suits five people. See the pricing page.",
        "Support by email",
        "Product updates",
        "A note",
      ].join("\n"),
    )
  })

  it("leaves out code blocks, tables and images", () => {
    const markdown = [
      "Here is the summary.",
      "```ts",
      "const plan = 'team'",
      "```",
      "| Plan | Seats |",
      "| --- | --- |",
      "| Team | 5 |",
      "![A chart](chart.png)",
      "That is all.",
    ].join("\n")

    expect(toSpokenText(markdown)).toBe("Here is the summary.\nThat is all.")
  })

  it("stops a long text at the last sentence that fits", () => {
    const sentence = "This sentence is about the product. "
    const markdown = sentence.repeat(200)

    const spoken = toSpokenText(markdown)

    expect(spoken.length).toBeLessThanOrEqual(SPOKEN_TEXT_MAX_CHARS)
    expect(spoken.endsWith("product.")).toBe(true)
  })
})
