import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

/**
 * Opens a tab of the side panel as a person does: the bar's button shows the panel, on the
 * settings, then its « + » menu opens the tab its item names.
 */
export async function openInSidePanel(item: string | RegExp) {
  // The button says what a click does: it shows the panel, or hides the panel that shows.
  const toggle = await screen.findByRole("button", { name: /^(Show|Hide) the side panel$/ })
  if (toggle.getAttribute("aria-label") === "Show the side panel") await userEvent.click(toggle)
  await userEvent.click(await screen.findByRole("button", { name: "Open in the panel" }))
  await userEvent.click(await screen.findByRole("menuitem", { name: item }))
}

/**
 * Closes the side panel, every tab, as a person does from its row: beside the page, the panel's
 * options hold its closing with its widths; over the page, a plain button closes it.
 */
export async function closeSidePanel() {
  const options = screen.queryByRole("button", { name: "Panel options" })
  if (options) await userEvent.click(options)
  await userEvent.click(await screen.findByRole("button", { name: "Close the panel" }))
}
