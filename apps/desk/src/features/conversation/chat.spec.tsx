import { describe, expect, it } from "vitest"
import { LOCALES, SPEECH_LANGUAGES } from "@/app/i18n"
import { chat } from "./chat"

describe("the Desk's chat", () => {
  it.each(LOCALES)("dictates in the speech language of %s", (locale) => {
    expect(chat.speechLanguageOf(locale)).toBe(SPEECH_LANGUAGES[locale])
  })

  it("dictates in the default language's speech language for a language the Desk does not speak", () => {
    expect(chat.speechLanguageOf("ja")).toBe(SPEECH_LANGUAGES.en)
  })

  it("names the Desk to the MCP Apps it hosts", () => {
    expect(chat.host.name).toBe("caseai-connect-desk")
  })
})
