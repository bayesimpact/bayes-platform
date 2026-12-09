import { screen } from "@testing-library/react"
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
