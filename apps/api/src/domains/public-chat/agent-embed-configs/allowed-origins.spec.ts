import { parseAllowedOrigins } from "./allowed-origins"

describe("parseAllowedOrigins", () => {
  it("keeps origins as a browser writes them", () => {
    expect(parseAllowedOrigins(["https://site.example", "http://localhost:8080"])).toEqual({
      ok: true,
      origins: ["https://site.example", "http://localhost:8080"],
    })
  })

  it("normalizes case, a trailing slash, spaces and the default port, and drops duplicates", () => {
    expect(
      parseAllowedOrigins([
        " https://Site.Example/ ",
        "https://site.example:443",
        "https://site.example",
      ]),
    ).toEqual({ ok: true, origins: ["https://site.example"] })
  })

  it("accepts an empty list", () => {
    expect(parseAllowedOrigins([])).toEqual({ ok: true, origins: [] })
  })

  it.each([
    "site.example",
    "https://site.example/page",
    "https://site.example/?a=1",
    "https://site.example/#top",
    "https://site.example/#",
    "https://user:secret@site.example",
    "https://*.site.example",
    "ftp://site.example",
    "https://site.example; script-src *",
    "*",
    "",
  ])("refuses %p", (entry) => {
    expect(parseAllowedOrigins([entry])).toEqual({ ok: false, invalid: [entry] })
  })

  it("lists every refused entry, and refuses what is not a list of strings", () => {
    expect(parseAllowedOrigins(["https://ok.example", "nope", 3])).toEqual({
      ok: false,
      invalid: ["nope", "3"],
    })
    expect(parseAllowedOrigins("https://ok.example")).toEqual({
      ok: false,
      invalid: ["https://ok.example"],
    })
  })
})
