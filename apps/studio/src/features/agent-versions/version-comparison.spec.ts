import { describe, expect, it } from "vitest"
import { buildAgentVersion } from "@/test/factories/agents.factory"
import { compareVersions } from "./version-comparison"

const draft = buildAgentVersion({ revision: 4, isDraft: true })
const newest = buildAgentVersion({ revision: 3 })
const production = buildAgentVersion({ revision: 2, isProduction: true })
const first = buildAgentVersion({ revision: 1 })
const versions = [draft, newest, production, first]

describe("compareVersions", () => {
  it("shows the newest version when none is asked, or when the one asked is gone", () => {
    expect(compareVersions(versions, null, "production")?.shown).toBe(draft)
    expect(compareVersions(versions, 9, "production")?.shown).toBe(draft)
    expect(compareVersions([], null, "production")).toBeNull()
  })

  it("reads the diff from the older version to the newer one, whatever is compared", () => {
    expect(compareVersions(versions, 3, "previous")?.pair).toEqual({
      before: production,
      after: newest,
    })
    expect(compareVersions(versions, 3, "production")?.pair).toEqual({
      before: production,
      after: newest,
    })
    expect(compareVersions(versions, 1, "production")?.pair).toEqual({
      before: first,
      after: production,
    })
    expect(compareVersions(versions, 1, "draft")?.pair).toEqual({ before: first, after: draft })
  })

  it("falls back to a comparison the version has", () => {
    // The version in production is not compared with itself, nor the draft with itself.
    expect(compareVersions(versions, 2, "production")?.mode).toBe("previous")
    expect(compareVersions(versions, 4, "draft")?.mode).toBe("previous")
    // The first version has none before it.
    expect(compareVersions(versions, 1, "previous")?.mode).toBe("production")
    expect(compareVersions([first], 1, "production")?.pair).toBeNull()
  })

  it("says why a version cannot be deleted", () => {
    expect(compareVersions(versions, 4, "production")?.deleteBlocker).toBeNull()
    expect(compareVersions(versions, 2, "production")?.deleteBlocker).toBe("production")
    expect(compareVersions(versions, 1, "production")?.deleteBlocker).toBeNull()
    expect(compareVersions([newest, production], 3, "production")?.deleteBlocker).toBe("latest")
    expect(compareVersions([draft], 4, "production")?.deleteBlocker).toBe("neverSaved")
  })
})
