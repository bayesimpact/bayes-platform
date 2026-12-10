import { screen, waitForElementToBeRemoved, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

/**
 * Opens a tab of the side panel as a person does, in a spec of an app on the host
 * (`SidePanelHostProvider`): the bar's button shows the panel, on its default tab, then its « + »
 * menu opens the tab its item names.
 */
export async function openInSidePanel(item: string | RegExp) {
  // The bar's button shows the panel, and leaves while the panel shows.
  const button = await screen.findByRole("button", {
    name: /^(Show the side panel|Open in the panel)$/,
  })
  if (button.getAttribute("aria-label") === "Show the side panel") await userEvent.click(button)
  await userEvent.click(await screen.findByRole("button", { name: "Open in the panel" }))
  await userEvent.click(await screen.findByRole("menuitem", { name: item }))
}

/**
 * Closes the side panel, every tab, as a person does from its row: beside the page, a click of
 * the panel's options button closes it; over the page, a plain button does.
 */
export async function closeSidePanel() {
  const button = await screen.findByRole("button", { name: /^(Panel options|Close the panel)$/ })
  await userEvent.click(button)
}

/**
 * The tabs of the side panel's row, in its order, and none of the tabs a tab shows, such as the
 * sections of a form: the row is the tab list that holds the host's tabs. Empty while the panel
 * is closed.
 */
export function sidePanelTabs(): HTMLElement[] {
  const row = screen
    .queryAllByRole("tablist")
    .find((list) => list.querySelector("[data-side-panel-tab]") !== null)
  return row ? within(row).getAllByRole("tab") : []
}

/** The titles of the side panel's tabs, in the order of its row. */
export function tabTitles(): (string | null)[] {
  return sidePanelTabs().map((tab) => tab.textContent)
}

/**
 * What the bar's side panel button lists when the pointer rests on it: the line that shows the
 * panel, then what the page can open in it. The menu closes before it returns, as Escape asks.
 */
export async function barMenuItems(): Promise<(string | null)[]> {
  const button = await screen.findByRole("button", { name: "Show the side panel" })
  await userEvent.hover(button)
  const items = await screen.findAllByRole("menuitem")
  const titles = items.map((item) => item.textContent)
  await userEvent.keyboard("{Escape}")
  // The menu leaves at once, or after its animation.
  if (screen.queryByRole("menu")) await waitForElementToBeRemoved(() => screen.queryByRole("menu"))
  return titles
}
