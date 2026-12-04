import { describe, expect, it } from "vitest"
import { versionStatusOf } from "./version-status"

describe("versionStatusOf", () => {
  it("tells the draft, the version in production and the others apart", () => {
    expect(versionStatusOf({ isDraft: true, isProduction: false })).toBe("draft")
    expect(versionStatusOf({ isDraft: false, isProduction: true })).toBe("production")
    expect(versionStatusOf({ isDraft: false, isProduction: false })).toBe("saved")
  })

  it("counts a version no longer listed as a saved one", () => {
    expect(versionStatusOf(undefined)).toBe("saved")
  })
})
