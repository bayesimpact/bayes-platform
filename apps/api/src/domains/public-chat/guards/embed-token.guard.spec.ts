import { allowedCallerOrigins } from "./embed-token.guard"

const sites = ["https://www.partner.example", "https://app.partner.example"]
const env = { WEB_AGENT_EMBED_URL: "https://embed.platform.example/" }

describe("allowedCallerOrigins", () => {
  it("checks nothing when the list of allowed sites is empty, in both modes", () => {
    expect(allowedCallerOrigins({ integrationMode: "widget", allowedOrigins: [] }, env)).toBeNull()
    expect(allowedCallerOrigins({ integrationMode: "api", allowedOrigins: [] }, env)).toBeNull()
  })

  it("accepts the allowed sites in API mode", () => {
    expect(allowedCallerOrigins({ integrationMode: "api", allowedOrigins: sites }, env)).toEqual(
      sites,
    )
  })

  it("accepts the widget alone in widget mode, where the sites frame it", () => {
    expect(allowedCallerOrigins({ integrationMode: "widget", allowedOrigins: sites }, env)).toEqual(
      ["https://embed.platform.example"],
    )
  })

  it("accepts each address of the widget in widget mode, when it has several", () => {
    expect(
      allowedCallerOrigins(
        { integrationMode: "widget", allowedOrigins: sites },
        { ...env, WEB_AGENT_EMBED_EXTRA_URLS: "https://widget.platform.example, " },
      ),
    ).toEqual(["https://embed.platform.example", "https://widget.platform.example"])
  })

  it("checks nothing in widget mode when the API does not know the widget's origin", () => {
    expect(
      allowedCallerOrigins({ integrationMode: "widget", allowedOrigins: sites }, {}),
    ).toBeNull()
    expect(
      allowedCallerOrigins(
        { integrationMode: "widget", allowedOrigins: sites },
        {
          WEB_AGENT_EMBED_URL: "  ",
          WEB_AGENT_EMBED_EXTRA_URLS: "https://widget.platform.example",
        },
      ),
    ).toBeNull()
  })
})
