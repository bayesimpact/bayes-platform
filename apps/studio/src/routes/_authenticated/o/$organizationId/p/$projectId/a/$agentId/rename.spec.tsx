import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildAgentSettingsWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf, routerPathOf } from "@/test/studio-urls"

/** Renders the page of the agent of a world with every feature, and returns the world. */
function renderSettingsWorld() {
  const world = buildAgentSettingsWorld()
  server.use(...worldHandlers(world))
  const { router } = renderApp(agentUrlOf(world))
  return { world, router }
}

/** Opens the sheet that renames the agent from the sidebar, and returns its field of the name. */
async function openRenameSheet() {
  await userEvent.click(await screen.findByRole("button", { name: "Rename agent" }))
  const sheet = await screen.findByRole("dialog", { name: "Rename Helpful Assistant" })
  return { sheet, name: within(sheet).getByRole("textbox", { name: "Name" }) }
}

describe("the sheet that renames an agent", () => {
  it("opens from the sidebar, named in the URL, on the agent's name", async () => {
    const { router } = renderSettingsWorld()

    const { name } = await openRenameSheet()

    expect(name).toHaveValue("Helpful Assistant")
    expect(router.state.location.search).toEqual({ rename: true })
  })

  it("renames the agent at once, by its button, and the sidebar names it", async () => {
    const { world } = renderSettingsWorld()
    const { sheet, name } = await openRenameSheet()

    await userEvent.clear(name)
    await userEvent.type(name, "Pricing Guide")
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }))

    await waitFor(() => expect(world.agentRenames).toEqual(["Pricing Guide"]))
    expect(world.settingsUpdates).toEqual([])
    expect(await screen.findByRole("dialog", { name: "Rename Pricing Guide" })).toBeInTheDocument()
    // The sheet closes with nothing left to save, on the sidebar that names the agent anew.
    await userEvent.keyboard("{Escape}")
    expect(
      await screen.findByRole("button", { name: "Switch agent, current agent: Pricing Guide" }),
    ).toBeInTheDocument()
  })

  it("refuses a name too short, and renames nothing", async () => {
    const { world } = renderSettingsWorld()
    const { sheet, name } = await openRenameSheet()

    await userEvent.clear(name)
    await userEvent.type(name, "Hi{Enter}")

    expect(within(sheet).getByText("Name must be at least 3 characters")).toBeInTheDocument()
    expect(within(sheet).getByRole("button", { name: "Save" })).toBeDisabled()
    expect(world.agentRenames).toEqual([])
  })

  it("asks before it closes with a name not saved", async () => {
    const { world } = renderSettingsWorld()
    const { sheet, name } = await openRenameSheet()
    await userEvent.type(name, " v2")

    await userEvent.click(within(sheet).getByRole("button", { name: "Close" }))
    const confirmation = await screen.findByRole("alertdialog", { name: "Unsaved changes" })
    await userEvent.click(within(confirmation).getByRole("button", { name: "Discard" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(world.agentRenames).toEqual([])
  })

  it("asks before a link drops a name not saved, then follows it", async () => {
    const { world, router } = renderSettingsWorld()
    const { name } = await openRenameSheet()
    await userEvent.type(name, " v2")

    // A step back in the browser asks the same: the tests' history does not block one.
    void router.navigate({ to: routerPathOf(agentUrlOf(world)), search: {} })
    const confirmation = await screen.findByRole("alertdialog", { name: "Unsaved changes" })
    expect(router.state.location.search).toEqual({ rename: true })
    await userEvent.click(within(confirmation).getByRole("button", { name: "Discard" }))

    await waitFor(() => expect(router.state.location.search).toEqual({}))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(world.agentRenames).toEqual([])
  })

  it("is not offered to a person who may not change the agent", async () => {
    const world = buildAgentSettingsWorld()
    const agent = required(world.agents[0], "the agent")
    agent.permissions = agent.permissions.filter((permission) => permission !== "agent.update")
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await screen.findByRole("button", { name: "Show the side panel" })
    expect(screen.queryByRole("button", { name: "Rename agent" })).not.toBeInTheDocument()
  })
})
