import { createBrowserHistory } from "@tanstack/react-router"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, onTestFinished } from "vitest"
import { AppProviders } from "@/app/providers"
import { createQueryClient } from "@/app/query-client"
import { createAppRouter } from "@/app/router"
import { buildAgentSettingsWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { agentUrlOf } from "@/test/studio-urls"

/**
 * Renders the app on the browser's own history, which is the one that hears the browser about
 * to reload or close the page: the memory history of `renderApp` never does.
 */
function renderInBrowserHistory() {
  const world = buildAgentSettingsWorld()
  server.use(...worldHandlers(world))
  const urlBefore = window.location.href
  window.history.replaceState(null, "", agentUrlOf(world, "Helpful Assistant"))
  const history = createBrowserHistory()
  onTestFinished(() => {
    history.destroy()
    window.history.replaceState(null, "", urlBefore)
  })
  const queryClient = createQueryClient({ isRetrying: false })
  render(
    <AppProviders queryClient={queryClient} router={createAppRouter(queryClient, { history })} />,
  )
}

/** Whether the browser asks the person before it leaves the page. */
function asksBeforeUnload(): boolean {
  const event = new Event("beforeunload", { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

/** Opens the settings panel on one of its tabs, and returns the panel. */
async function openSettingsTab(tabName: string) {
  await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
  const panel = await screen.findByRole("complementary", { name: "Settings" })
  await userEvent.click(await within(panel).findByRole("tab", { name: tabName }))
  return panel
}

describe("the browser, before it reloads or closes the page of an agent", () => {
  it("asks while a tab saved by its own button holds changes, and not once they are dropped", async () => {
    renderInBrowserHistory()
    const panel = await openSettingsTab("Orchestration")
    const addAgent = await within(panel).findByRole("button", { name: "Add Plan Advisor" })
    expect(asksBeforeUnload()).toBe(false)

    await userEvent.click(addAgent)
    expect(asksBeforeUnload()).toBe(true)

    await userEvent.click(within(panel).getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(asksBeforeUnload()).toBe(false))
  })

  it("asks while the Embed sheet holds changes, and not once they are dropped", async () => {
    renderInBrowserHistory()
    await userEvent.click(await screen.findByRole("button", { name: "Embed" }))
    const sheet = await screen.findByRole("dialog", { name: "Embed" })
    const title = await within(sheet).findByRole("textbox", { name: "Widget title" })
    expect(asksBeforeUnload()).toBe(false)

    await userEvent.type(title, "Ask us")
    expect(asksBeforeUnload()).toBe(true)

    await userEvent.click(within(sheet).getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(asksBeforeUnload()).toBe(false))
  })

  it("asks while the categories sheet holds changes, and not once they are dropped", async () => {
    renderInBrowserHistory()
    const categories = { name: "Conversation categories" }
    await userEvent.click(await screen.findByRole("button", categories))
    const sheet = await screen.findByRole("dialog", categories)
    const product = await within(sheet).findByRole("checkbox", { name: "Product" })
    expect(asksBeforeUnload()).toBe(false)

    await userEvent.click(product)
    expect(asksBeforeUnload()).toBe(true)

    await userEvent.click(within(sheet).getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(asksBeforeUnload()).toBe(false))
  })

  it("asks while the draft does not hold what the form shows", async () => {
    renderInBrowserHistory()
    const panel = await openSettingsTab("Model")

    const temperature = await within(panel).findByRole("spinbutton", { name: "Temperature" })
    await userEvent.clear(temperature)
    await userEvent.type(temperature, "9")

    await waitFor(() =>
      expect(within(panel).getByRole("status")).toHaveTextContent("Unsaved changes"),
    )
    expect(asksBeforeUnload()).toBe(true)
  })
})
