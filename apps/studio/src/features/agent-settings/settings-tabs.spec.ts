import { describe, expect, it } from "vitest"
import { type SettingsTab, shownTabOf, tabOfOldEditorLink } from "./settings-tabs"

describe("shownTabOf", () => {
  const tabs: SettingsTab[] = ["general", "model", "sources", "tools"]

  it("shows the tab the URL names, when the agent has it", () => {
    expect(shownTabOf(tabs, "tools")).toBe("tools")
  })

  it("falls back to the first tab for no tab, an unknown one or one the agent does not have", () => {
    expect(shownTabOf(tabs, undefined)).toBe("general")
    expect(shownTabOf(tabs, "billing")).toBe("general")
    expect(shownTabOf(tabs, "embed")).toBe("general")
    expect(shownTabOf(tabs, "constructor")).toBe("general")
  })
})

describe("tabOfOldEditorLink", () => {
  it("renames the two tabs the editor of apps/web names otherwise", () => {
    expect(tabOfOldEditorLink("mcpServers")).toBe("mcp")
    expect(tabOfOldEditorLink("orchestration")).toBe("subAgents")
  })

  it("keeps the name of the other tabs, and of no tab", () => {
    for (const tab of ["general", "model", "output", "sources", "tools", "categories", "embed"]) {
      expect(tabOfOldEditorLink(tab)).toBe(tab)
    }
    expect(tabOfOldEditorLink(undefined)).toBeUndefined()
    expect(tabOfOldEditorLink("toString")).toBe("toString")
  })
})
