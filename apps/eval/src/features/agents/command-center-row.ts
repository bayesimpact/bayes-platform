import type { KeyboardEvent } from "react"
import { ROW_START, tabBeside, tabOfDigit } from "./command-center"

/** What a key press holds that the row of the tabs reads. */
type RowKey = Pick<KeyboardEvent, "key" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey" | "target">

/** The row of the tabs as its keys see it. */
type RowOfTabs = {
  tabIds: string[]
  shownTab: string | undefined
  /** Whether the row starts with a control. */
  hasStart: boolean
  isSearchEmpty: boolean
}

/** Whether a stop of the row is its start, which holds a control and no tab. */
export const isRowStart = (stop: string): boolean => stop === ROW_START

/** The end of the row that holds an element, such as the one a key was pressed on. */
function rowEndOf(target: EventTarget): string | undefined {
  if (!(target instanceof Element)) return undefined
  return target.closest<HTMLElement>("[data-row-end]")?.dataset.rowEnd
}

/**
 * Where a key of the command center goes: a tab to show, the start of the row to give the focus
 * to, or nowhere. Tab goes one stop to the right and Shift+Tab one to the left, around the ends:
 * the stops are the tabs and, before them, the control the row starts with, so the keyboard
 * reaches it too. A digit names the tab of its rank while the search is empty, since a digit is
 * also a letter of a search. Without tabs, the keys keep their own meaning.
 */
export function keyStopOf(event: RowKey, row: RowOfTabs): string | undefined {
  if (row.tabIds.length === 0 || event.altKey || event.ctrlKey || event.metaKey) return undefined
  if (event.key !== "Tab") {
    return row.isSearchEmpty ? tabOfDigit(row.tabIds, event.key) : undefined
  }
  const stops = [...(row.hasStart ? [ROW_START] : []), ...row.tabIds]
  return tabBeside(stops, rowEndOf(event.target) ?? row.shownTab, event.shiftKey ? -1 : 1)
}

/** Gives the focus to the control of an end of the row, inside the command center. */
export function focusRowEnd(commandCenter: Element, end: string): void {
  commandCenter.querySelector<HTMLElement>(`[data-row-end="${end}"] button`)?.focus()
}
