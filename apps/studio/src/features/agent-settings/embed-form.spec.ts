import { describe, expect, it } from "vitest"
import { embedConfigOf, embedFormValuesOf, embedLinksOf, helpPageUrlOf } from "./embed-form"

describe("the Embed tab's fields", () => {
  it("hold a configuration, and send it back with its blank fields as null", () => {
    const values = embedFormValuesOf({
      embedToken: "token",
      isEnabled: true,
      allowedOrigins: ["https://a.example.org", "https://b.example.org"],
      title: "Help",
      logoUrl: null,
      primaryColor: null,
      bannerText: null,
    })

    expect(values.allowedOrigins).toBe("https://a.example.org, https://b.example.org")
    expect(
      embedConfigOf({ ...values, allowedOrigins: " https://a.example.org, \n ", title: " " }),
    ).toEqual({
      isEnabled: true,
      allowedOrigins: ["https://a.example.org"],
      title: null,
      logoUrl: null,
      primaryColor: null,
      bannerText: null,
    })
  })

  it("build the snippet, the public page and the API's base URL on the embed bundle's URL", () => {
    expect(embedLinksOf("token", "https://embed.example.org/", "https://app.example.org")).toEqual({
      snippet: '<script src="https://embed.example.org/launcher.js" data-token="token"></script>',
      publicPage: "https://embed.example.org/index.html?embedToken=token&displayMode=drawer",
      apiBaseUrl: "https://app.example.org/public/v1/agents/token",
    })
  })
})

describe("helpPageUrlOf", () => {
  it("opens the page in French or in English, and none without a help center", () => {
    expect(helpPageUrlOf("https://help.example.org/", "fr", "agent-embed")).toBe(
      "https://help.example.org/fr/agent-embed",
    )
    expect(helpPageUrlOf("https://help.example.org", "pl", "agent-embed")).toBe(
      "https://help.example.org/en/agent-embed",
    )
    expect(helpPageUrlOf(undefined, "fr", "agent-embed")).toBeNull()
  })
})
