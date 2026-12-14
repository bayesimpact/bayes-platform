import { describe, expect, it } from "vitest"
import { isChatAllowedHere } from "./api-base"

describe("isChatAllowedHere", () => {
  it("always allows the chat inside a frame", () => {
    expect(isChatAllowedHere(true, { isPublicPageEnabled: "false" })).toBe(true)
  })

  it("refuses the chat as a page of its own when the public page is off", () => {
    expect(isChatAllowedHere(false, { isPublicPageEnabled: "false" })).toBe(false)
  })

  it("allows the page when the public page is on, or when the API injected no configuration", () => {
    expect(isChatAllowedHere(false, { isPublicPageEnabled: "true" })).toBe(true)
    expect(isChatAllowedHere(false, {})).toBe(true)
  })
})
