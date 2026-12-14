/** A tab of the row, by its id, with the width it takes in pixels. */
export type MeasuredTab = { id: string; width: number }

export type TabOverflowOptions = {
  /** The row's tabs, in their order. */
  tabs: MeasuredTab[]
  /** The tab in front, which always stays in the row. */
  activeTabId: string | null
  /** The room the tabs have, in pixels. */
  availableWidth: number
  /** The space between two tabs, in pixels. */
  gap: number
  /** The room the « More tabs » button takes after the tabs, the space before it included. */
  moreButtonWidth: number
}

/** The width of a run of tabs side by side. */
const widthOf = (tabs: MeasuredTab[], gap: number) =>
  tabs.reduce((total, tab) => total + tab.width, 0) + gap * Math.max(tabs.length - 1, 0)

/** The longest start of `tabs` that fits in `room`, at least `minimum` of them. */
function startThatFits(tabs: MeasuredTab[], room: number, gap: number, minimum: number) {
  let count = 0
  while (count < tabs.length && widthOf(tabs.slice(0, count + 1), gap) <= room) count++
  return tabs.slice(0, Math.max(count, minimum))
}

/**
 * The ids of the tabs the row shows, in their order: every tab when all fit; else as many as fit
 * beside the « More tabs » button, which lists the others. The tab in front always shows: when it
 * would not fit in its place, it takes the place of the last tab that fits, or of as many as its
 * width asks, and the others keep their order.
 */
export function visibleTabIdsOf({
  tabs,
  activeTabId,
  availableWidth,
  gap,
  moreButtonWidth,
}: TabOverflowOptions): string[] {
  if (widthOf(tabs, gap) <= availableWidth) return tabs.map((tab) => tab.id)
  const room = availableWidth - moreButtonWidth
  const active = tabs.find((tab) => tab.id === activeTabId)
  const fitting = startThatFits(tabs, room, gap, active ? 0 : 1)
  if (!active || fitting.includes(active)) return fitting.map((tab) => tab.id)
  // The others that fit with the tab in front after them, which shows whatever its width.
  const others = tabs.filter((tab) => tab !== active)
  const before = startThatFits(others, room - active.width - gap, gap, 0)
  return [...before, active].map((tab) => tab.id)
}
