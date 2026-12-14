import { describe, expect, it } from "vitest"
import { parseAllowedOriginsText, toHelpPageUrl, toPublicApiOrigin } from "./embed-tab.helpers"

describe("toPublicApiOrigin", () => {
  it("removes the /api suffix of the private API", () => {
    expect(toPublicApiOrigin("https://platform.example.org/api")).toBe(
      "https://platform.example.org",
    )
  })

  it("ignores a trailing slash", () => {
    expect(toPublicApiOrigin("https://platform.example.org/api/")).toBe(
      "https://platform.example.org",
    )
  })

  it("keeps a URL without the /api suffix", () => {
    expect(toPublicApiOrigin("http://localhost:3000")).toBe("http://localhost:3000")
  })
})

describe("parseAllowedOriginsText", () => {
  it("reads one site per line, or separated by commas, as origins", () => {
    expect(
      parseAllowedOriginsText(
        "https://www.example.org/\n\n https://App.example.org , http://localhost:8080\nhttps://www.example.org",
      ),
    ).toEqual({
      origins: ["https://www.example.org", "https://app.example.org", "http://localhost:8080"],
      invalid: [],
    })
  })

  it("gives an empty list for an empty text", () => {
    expect(parseAllowedOriginsText("  \n")).toEqual({ origins: [], invalid: [] })
  })

  it("names the entries that are not a site address, as typed", () => {
    expect(
      parseAllowedOriginsText(
        "www.example.org\nhttps://www.example.org/chat\nhttps://*.example.org\nhttps://ok.example.org",
      ),
    ).toEqual({
      origins: ["https://ok.example.org"],
      invalid: ["www.example.org", "https://www.example.org/chat", "https://*.example.org"],
    })
  })
})

describe("toHelpPageUrl", () => {
  it("opens the page in the language of the app", () => {
    expect(toHelpPageUrl("https://help.example.org/", "fr-FR", "public-chat-api")).toBe(
      "https://help.example.org/fr/public-chat-api",
    )
  })

  it("falls back to English", () => {
    expect(toHelpPageUrl("https://help.example.org", "de", "agent-embed")).toBe(
      "https://help.example.org/en/agent-embed",
    )
  })

  it("returns null without a help center", () => {
    expect(toHelpPageUrl(undefined, "fr", "agent-embed")).toBeNull()
  })
})
