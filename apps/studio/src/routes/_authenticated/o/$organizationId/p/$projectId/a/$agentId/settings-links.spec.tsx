import { closeSidePanel } from "@bayes-platform/app-ui/testing/side-panel"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildAgentSettingsWorld, buildStudioWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { agentUrlOf, routerPathOf } from "@/test/studio-urls"

const findPanel = () => screen.findByRole("complementary", { name: "Settings" })

/**
 * Waits for the panel to show a tab, and returns the panel: a panel opened by its URL shows its
 * skeleton first, and a tab that follows a list shows once the list is read.
 */
async function findPanelOnTab(tabName: string) {
  await waitFor(() =>
    expect(
      within(screen.getByRole("complementary", { name: "Settings" })).getByRole("tab", {
        name: tabName,
      }),
    ).toHaveAttribute("aria-selected", "true"),
  )
  return findPanel()
}

describe("a link to the settings of an agent", () => {
  it("opens the panel on the tab it names", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}?settings=true&tab=model`)

    const panel = await findPanelOnTab("Model")

    expect(
      await within(panel).findByRole("spinbutton", { name: "Temperature" }),
    ).toBeInTheDocument()
  })

  it("is spent once the person closes the panel, so a reload finds it closed", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${agentUrlOf(world)}?settings=true&tab=model`)
    await findPanelOnTab("Model")

    await closeSidePanel()

    await waitFor(() => expect(router.state.location.search).toEqual({}))
  })

  it("opens the panel on its first tab for a tab no agent has", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}?settings=true&tab=billing`)

    await findPanelOnTab("General")
  })

  it("opens the panel on its first tab for a tab this agent does not have", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    // The project of the main world does not embed its agents.
    renderApp(`${agentUrlOf(world)}?settings=true&tab=embed`)

    const panel = await findPanelOnTab("General")

    expect(within(panel).queryByRole("tab", { name: "Embed" })).not.toBeInTheDocument()
  })
})

describe("the tab of the settings, in the URL", () => {
  it("is the tab the person picks, and leaves the URL when the panel closes", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))
    await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
    const panel = await findPanel()

    await userEvent.click(await within(panel).findByRole("tab", { name: "Tools" }))
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: "tools" }))

    await closeSidePanel()
    await waitFor(() => expect(router.state.location.search).toEqual({}))
    // The panel opens again on its first tab, from the bar's button, back once the panel closed.
    await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
    await findPanelOnTab("General")
  })

  it("follows the person from one page of the agent to the next", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))
    await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
    await userEvent.click(await within(await findPanel()).findByRole("tab", { name: "Tools" }))

    await userEvent.click(screen.getByRole("link", { name: "Refund after a downgrade" }))

    expect(await screen.findByText(/It depends on your plan/)).toBeInTheDocument()
    expect(router.state.location.search).toEqual({ tab: "tools" })
    await findPanelOnTab("Tools")
  })
})

describe("the full-page agent editor", () => {
  async function findEditorOnTab(name: string) {
    const editor = await screen.findByRole("region", { name: "Settings" })
    await waitFor(() =>
      expect(within(editor).getByRole("tab", { name })).toHaveAttribute("aria-selected", "true"),
    )
    return editor
  }

  it("opens without a chat or side panel and links back to the agent in Studio", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${agentUrlOf(world)}/edit`)
    await findEditorOnTab("General")
    expect(router.state.location.pathname).toBe(`${routerPathOf(agentUrlOf(world))}/edit`)
    expect(screen.queryByRole("complementary", { name: "Settings" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Switch agent/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "New conversation" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /the sidebar/ })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute(
      "href",
      `/studio${routerPathOf(agentUrlOf(world))}`,
    )
    expect(screen.queryByRole("button", { name: "Embed" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("tab", { name: "Model" }))
    await findEditorOnTab("Model")
  })

  it("groups the editor actions with the settings tabs and opens Embed", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, "Helpful Assistant")}/edit`)
    const editor = within(await findEditorOnTab("General"))
    for (const name of ["Rename agent", "Conversation categories", "Embed"]) {
      expect(await editor.findByRole("button", { name })).toBeVisible()
    }
    const history = editor.getByRole("button", { name: "Version history" })
    expect(editor.getByRole("status")).toAppearBefore(history)
    expect(history).toAppearBefore(editor.getByRole("tablist"))
    await userEvent.click(editor.getByRole("button", { name: "Embed" }))
    expect(await screen.findByRole("dialog", { name: "Embed" })).toBeVisible()
  })

  it("opens the tab its link names, under the name the tab has here", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${agentUrlOf(world, "Helpful Assistant")}/edit?tab=orchestration`)

    const panel = await findEditorOnTab("Orchestration")

    expect(router.state.location.search).toEqual({ tab: "subAgents" })
    expect(await within(panel).findByRole("textbox", { name: "Tool name" })).toBeInTheDocument()
  })

  it("opens a tab that waits for its list, once the list is read", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, "Helpful Assistant")}/edit?tab=mcpServers`)

    const panel = await findEditorOnTab("MCP Servers")

    expect(await within(panel).findByText("Ticket tracker")).toBeInTheDocument()
  })

  it("opens advanced instructions for an extraction agent and returns to plain text", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, "Document Reader")}/edit`)
    const editor = within(await findEditorOnTab("General"))
    const toggle = await editor.findByRole("switch", { name: "Advanced mode" })
    await userEvent.click(toggle)
    expect(editor.queryByRole("textbox", { name: "Instructions" })).not.toBeInTheDocument()
    await userEvent.click(toggle)
    expect(editor.getByRole("textbox", { name: "Instructions" })).toBeVisible()
  })

  it("opens the settings of an extraction agent on their own page", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${agentUrlOf(world, "Document Reader")}/edit?tab=output`)

    await findEditorOnTab("Output")
    expect(router.state.location.pathname).toBe(
      `${routerPathOf(agentUrlOf(world, "Document Reader"))}/edit`,
    )
  })
})
