import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildAgentSettingsWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf, routerPathOf } from "@/test/studio-urls"

/** Renders the page of the agent of the world with every feature, and returns what a test reads. */
function renderSettingsWorld() {
  const world = buildAgentSettingsWorld()
  server.use(...worldHandlers(world))
  return { world, ...renderApp(agentUrlOf(world, "Helpful Assistant")) }
}

/** Opens the settings panel on one of its tabs, and returns the panel. */
async function openSettingsTab(tabName: string) {
  await userEvent.click(await screen.findByRole("button", { name: "Settings" }))
  const panel = await screen.findByRole("complementary", { name: "Agent Settings" })
  await userEvent.click(await within(panel).findByRole("tab", { name: tabName }))
  return panel
}

/** Adds a sub-agent in the Sub-agents tab, which the person does not save. */
async function addSubAgent(panel: HTMLElement) {
  await userEvent.click(await within(panel).findByRole("button", { name: "Add Plan Advisor" }))
  expect(within(panel).getAllByRole("textbox", { name: "Tool name" })).toHaveLength(2)
}

/** The question the panel asks before changes are lost. */
const findQuestion = () => screen.findByRole("alertdialog", { name: "Unsaved changes" })

const expectSettingsClosed = () =>
  waitFor(() =>
    expect(screen.queryByRole("complementary", { name: "Agent Settings" })).not.toBeInTheDocument(),
  )

describe("the changes of a tab saved by its own button", () => {
  it("are still there when the person comes back from another tab", async () => {
    renderSettingsWorld()
    const panel = await openSettingsTab("Orchestration")
    await addSubAgent(panel)

    await userEvent.click(within(panel).getByRole("tab", { name: "Embed" }))
    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Widget title" }),
      "Ask us",
    )
    await userEvent.click(within(panel).getByRole("tab", { name: "Orchestration" }))

    expect(await within(panel).findAllByRole("textbox", { name: "Tool name" })).toHaveLength(2)
    expect(within(panel).getByRole("button", { name: "Save" })).toBeEnabled()
    await userEvent.click(within(panel).getByRole("tab", { name: "Embed" }))
    expect(await within(panel).findByRole("textbox", { name: "Widget title" })).toHaveValue(
      "Ask us",
    )
  })

  it("ask before the panel closes, and stay when the person does", async () => {
    const { world } = renderSettingsWorld()
    const agent = required(world.agents[0], "the agent")
    const panel = await openSettingsTab("Orchestration")
    await addSubAgent(panel)

    await userEvent.click(screen.getByRole("button", { name: "Settings" }))
    const question = await findQuestion()
    expect(question).toHaveTextContent(
      "You have unsaved changes that will be lost. Do you want to discard them?",
    )
    await userEvent.click(within(question).getByRole("button", { name: "Cancel" }))

    expect(within(panel).getAllByRole("textbox", { name: "Tool name" })).toHaveLength(2)
    expect(world.subAgents[agent.id]).toHaveLength(1)
  })

  it("are dropped when the person says so, and the panel opens again on what was saved", async () => {
    renderSettingsWorld()
    const panel = await openSettingsTab("Embed")
    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Widget title" }),
      "Ask us",
    )

    await userEvent.keyboard("{Meta>}{Control>}j{/Control}{/Meta}")
    await userEvent.click(within(await findQuestion()).getByRole("button", { name: "Discard" }))
    await expectSettingsClosed()

    const reopened = await openSettingsTab("Embed")
    expect(await within(reopened).findByRole("textbox", { name: "Widget title" })).toHaveValue("")
  })

  it("follow the person from one page of the agent to the next, with no question", async () => {
    renderSettingsWorld()
    const panel = await openSettingsTab("Orchestration")
    await addSubAgent(panel)

    await userEvent.click(screen.getByRole("link", { name: "Analytics" }))
    expect(await screen.findByRole("heading", { name: "Agent analytics" })).toBeInTheDocument()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    const [newConversation] = screen.getAllByRole("link", { name: "New conversation" })
    await userEvent.click(required(newConversation, "the link to a new conversation"))

    // The panel is still open, on its tab, with the sub-agent the person added.
    const back = await screen.findByRole("complementary", { name: "Agent Settings" })
    expect(await within(back).findAllByRole("textbox", { name: "Tool name" })).toHaveLength(2)
  })

  it("ask before the person leaves the agent, and let them go on a yes", async () => {
    const { world, router } = renderSettingsWorld()
    const panel = await openSettingsTab("Orchestration")
    await addSubAgent(panel)
    const here = routerPathOf(agentUrlOf(world, "Helpful Assistant"))
    const switchAgent = async () => {
      await userEvent.click(
        screen.getByRole("button", { name: "Switch agent, current agent: Helpful Assistant" }),
      )
      const agents = await screen.findByRole("dialog", { name: "Switch agent" })
      await userEvent.click(within(agents).getByRole("option", { name: /Writing Helper/ }))
    }

    await switchAgent()
    await userEvent.click(within(await findQuestion()).getByRole("button", { name: "Cancel" }))
    expect(router.state.location.pathname).toBe(here)
    expect(within(panel).getAllByRole("textbox", { name: "Tool name" })).toHaveLength(2)

    await switchAgent()
    await userEvent.click(within(await findQuestion()).getByRole("button", { name: "Discard" }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(agentUrlOf(world, "Writing Helper")),
      ),
    )
  })

  it("keep the history of the versions closed until they are saved or dropped", async () => {
    renderSettingsWorld()
    const panel = await openSettingsTab("Orchestration")
    await addSubAgent(panel)

    await userEvent.click(within(panel).getByRole("button", { name: "Manage versions" }))

    expect(
      await screen.findByText("Fix the unsaved changes before you manage versions"),
    ).toBeInTheDocument()
    expect(screen.queryByRole("dialog", { name: "Version history" })).not.toBeInTheDocument()
  })
})
