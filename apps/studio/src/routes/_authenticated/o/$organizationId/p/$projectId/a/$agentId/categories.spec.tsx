import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildAgentSettingsWorld, buildStudioWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { agentUrlOf } from "@/test/studio-urls"

/** Renders the page of an agent of the world with every feature, and returns the world. */
function renderSettingsWorld(agentName = "Helpful Assistant") {
  const world = buildAgentSettingsWorld()
  server.use(...worldHandlers(world))
  renderApp(agentUrlOf(world, agentName))
  return world
}

const SHEET = { name: "Conversation categories" }

/** Opens the categories sheet from the sidebar, and returns it. */
async function openCategoriesSheet() {
  await userEvent.click(await screen.findByRole("button", SHEET))
  return screen.findByRole("dialog", SHEET)
}

describe("the categories button of the sidebar", () => {
  it("shows above Feedback for a conversation agent of a workspace with categories", async () => {
    renderSettingsWorld()

    const categories = await screen.findByRole("button", SHEET)
    const feedback = screen.getByRole("link", { name: "Feedback" })
    expect(
      categories.compareDocumentPosition(feedback) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it("does not show in a workspace without categories", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(await screen.findByRole("link", { name: "Feedback" })).toBeInTheDocument()
    expect(screen.queryByRole("button", SHEET)).not.toBeInTheDocument()
  })

  it("does not show for an extraction agent", async () => {
    renderSettingsWorld("Document Reader")

    expect(await screen.findByRole("button", { name: "Show the side panel" })).toBeInTheDocument()
    expect(screen.queryByRole("button", SHEET)).not.toBeInTheDocument()
  })

  it("opens the sheet from a link of the editor of apps/web to its categories tab", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${agentUrlOf(world, "Helpful Assistant")}/edit?tab=categories`)

    const sheet = await screen.findByRole("dialog", SHEET)

    expect(router.state.location.search).toEqual({ categories: true })
    expect(await within(sheet).findByRole("checkbox", { name: "Pricing" })).toBeChecked()
  })
})

describe("the categories sheet", () => {
  it("saves the categories ticked after a confirmation, and keeps a category in use", async () => {
    const world = renderSettingsWorld()
    const sheet = await openCategoriesSheet()
    const [pricing, product] = world.sessionCategories

    expect(await within(sheet).findByRole("checkbox", { name: "Pricing" })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
    await userEvent.click(within(sheet).getByRole("checkbox", { name: "Product" }))
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }))
    const confirmation = await screen.findByRole("alertdialog", {
      name: "Apply these settings now?",
    })
    await userEvent.click(within(confirmation).getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(world.settingsUpdates).toEqual([
        { projectAgentSessionCategoryIds: [pricing?.id, product?.id] },
      ]),
    )
    await waitFor(() => expect(within(sheet).getByRole("button", { name: "Save" })).toBeDisabled())
    expect(within(sheet).getByRole("checkbox", { name: "Product" })).toBeChecked()
  })

  it("asks before it closes with changes, and opens again on what was saved", async () => {
    const world = renderSettingsWorld()
    const sheet = await openCategoriesSheet()
    await userEvent.click(await within(sheet).findByRole("checkbox", { name: "Product" }))

    await userEvent.keyboard("{Escape}")
    const question = await screen.findByRole("alertdialog", { name: "Unsaved changes" })
    await userEvent.click(within(question).getByRole("button", { name: "Discard" }))
    await waitFor(() => expect(screen.queryByRole("dialog", SHEET)).not.toBeInTheDocument())

    const reopened = await openCategoriesSheet()
    expect(await within(reopened).findByRole("checkbox", { name: "Product" })).not.toBeChecked()
    expect(world.settingsUpdates).toEqual([])
  })
})
