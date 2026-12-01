import type { EmbedConfigOutputDto } from "@bayes-platform/studio-contracts"
import { describe, expect, it } from "vitest"
import {
  embedFormValuesOf,
  embedLinksOf,
  embedSaveOf,
  helpPageUrlOf,
  parseAllowedSites,
} from "./embed-form"

const config: EmbedConfigOutputDto = {
  embedToken: "token",
  isEnabled: true,
  integrationMode: "widget",
  allowedOrigins: ["https://a.example.org", "https://b.example.org"],
  isPublicPageEnabled: true,
  title: "Help",
  logoUrl: null,
  primaryColor: null,
  bannerText: null,
}

describe("the Embed tab's fields", () => {
  it("hold a configuration, with its sites one per line", () => {
    expect(embedFormValuesOf(config)).toEqual({
      isEnabled: true,
      integrationMode: "widget",
      allowedOrigins: "https://a.example.org\nhttps://b.example.org",
      isPublicPageEnabled: true,
      title: "Help",
      logoUrl: "",
      primaryColor: "",
      bannerText: "",
    })
  })

  it("send it back with its sites as origins and its blank fields as null", () => {
    const values = embedFormValuesOf(config)

    expect(
      embedSaveOf({
        ...values,
        integrationMode: "api",
        allowedOrigins: " https://a.example.org/ \n\n",
        title: " ",
      }),
    ).toEqual({
      isValid: true,
      changes: {
        isEnabled: true,
        integrationMode: "api",
        allowedOrigins: ["https://a.example.org"],
        isPublicPageEnabled: true,
        title: null,
        logoUrl: null,
        primaryColor: null,
        bannerText: null,
      },
    })
  })

  it("send nothing while an entry is no site address, and name it", () => {
    const values = embedFormValuesOf(config)

    expect(
      embedSaveOf({ ...values, allowedOrigins: "https://a.example.org\nexample.org/help" }),
    ).toEqual({ isValid: false, invalidSites: ["example.org/help"] })
  })

  it("only turn the integration off when it is off, whatever the hidden fields hold", () => {
    const values = embedFormValuesOf(config)

    expect(embedSaveOf({ ...values, isEnabled: false, allowedOrigins: "not a site" })).toEqual({
      isValid: true,
      changes: { isEnabled: false },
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

describe("parseAllowedSites", () => {
  it("reads one site per line or between commas, each once, as its origin", () => {
    expect(
      parseAllowedSites(
        "https://www.example.org/\nhttp://localhost:3000, HTTPS://WWW.EXAMPLE.ORG\n\n",
      ),
    ).toEqual({ origins: ["https://www.example.org", "http://localhost:3000"], invalid: [] })
  })

  it.each([
    "www.example.org",
    "https://www.example.org/help",
    "https://www.example.org?lang=fr",
    "https://www.example.org/#top",
    "https://user:secret@www.example.org",
    "ftp://www.example.org",
    "https://*.example.org",
  ])("refuses %s, which is no site address", (entry) => {
    expect(parseAllowedSites(entry)).toEqual({ origins: [], invalid: [entry] })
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
