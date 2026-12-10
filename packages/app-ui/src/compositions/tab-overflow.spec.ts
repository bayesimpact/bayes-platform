import { describe, expect, it } from "vitest"
import { type MeasuredTab, visibleTabIdsOf } from "./tab-overflow"

/** Five tabs of 100 pixels, a to e. */
const TABS: MeasuredTab[] = ["a", "b", "c", "d", "e"].map((id) => ({ id, width: 100 }))

const visible = (options: {
  tabs?: MeasuredTab[]
  activeTabId?: string | null
  availableWidth: number
}) =>
  visibleTabIdsOf({
    tabs: options.tabs ?? TABS,
    activeTabId: options.activeTabId ?? "a",
    availableWidth: options.availableWidth,
    gap: 10,
    moreButtonWidth: 40,
  })

describe("visibleTabIdsOf", () => {
  it("shows every tab when all fit, the gaps counted", () => {
    expect(visible({ availableWidth: 540 })).toEqual(["a", "b", "c", "d", "e"])
  })

  it("shows the tabs that fit beside the « More tabs » button, in their order", () => {
    // 539 holds no five tabs; 499 for the tabs beside the button holds four.
    expect(visible({ availableWidth: 539 })).toEqual(["a", "b", "c", "d"])
    expect(visible({ availableWidth: 300 })).toEqual(["a", "b"])
  })

  it("puts the tab in front in place of the last one that fits", () => {
    expect(visible({ availableWidth: 300, activeTabId: "e" })).toEqual(["a", "e"])
    expect(visible({ availableWidth: 300, activeTabId: "b" })).toEqual(["a", "b"])
  })

  it("gives a wide tab in front the place of as many tabs as it needs", () => {
    const tabs = TABS.map((tab) => (tab.id === "e" ? { ...tab, width: 210 } : tab))
    expect(visible({ tabs, availableWidth: 410, activeTabId: "e" })).toEqual(["a", "e"])
    expect(visible({ tabs, availableWidth: 300, activeTabId: "e" })).toEqual(["e"])
  })

  it("shows at least one tab, the one in front, however narrow the row", () => {
    expect(visible({ availableWidth: 50, activeTabId: "c" })).toEqual(["c"])
    expect(visible({ availableWidth: 50, activeTabId: null })).toEqual(["a"])
  })
})
