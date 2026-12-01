import { describe, expect, it } from "vitest"
import { agentSearchSchema, keepSettingsTab } from "./schemas"

describe("agentSearchSchema", () => {
  it("keeps the tab of the settings a link asks for, and leaves out what is not a text", () => {
    expect(agentSearchSchema.parse({ settings: true, tab: "model" })).toEqual({
      settings: true,
      tab: "model",
    })
    expect(agentSearchSchema.parse({ tab: 3 })).toEqual({})
  })
})

describe("keepSettingsTab", () => {
  type Search = { settings?: boolean; switchAgent?: boolean; tab?: string }
  /** The search of the next page, for a link that asks `asked` from a page whose search is `current`. */
  const nextSearchOf = (current: Search, asked: (current: Search) => Search) =>
    keepSettingsTab({ search: current, next: asked })

  it("keeps the tab for a link that says nothing of it", () => {
    expect(nextSearchOf({ tab: "model" }, () => ({}))).toEqual({ tab: "model" })
  })

  it("lets a link name another tab, or drop it", () => {
    expect(nextSearchOf({ tab: "model" }, () => ({ tab: "tools" }))).toEqual({ tab: "tools" })
    expect(nextSearchOf({ tab: "model" }, () => ({ tab: undefined }))).toEqual({ tab: undefined })
  })

  it("opens the settings a link asks for on their first tab", () => {
    expect(nextSearchOf({ tab: "model" }, () => ({ settings: true }))).toEqual({ settings: true })
  })

  it("adds nothing to a page that had no tab", () => {
    expect(nextSearchOf({}, () => ({ switchAgent: true }))).toEqual({ switchAgent: true })
  })
})
