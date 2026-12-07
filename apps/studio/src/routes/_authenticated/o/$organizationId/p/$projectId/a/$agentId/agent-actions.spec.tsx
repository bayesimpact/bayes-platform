import {
  AGENT_CREATE_PERMISSION,
  EVALUATION_UI_READ_PERMISSION,
} from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildStudioWorld, type StudioWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf, routerPathOf } from "@/test/studio-urls"

/**
 * Renders the first page of the world's agent, and opens the dialog that creates an agent from
 * the command center, at the end of the agents of its workspace.
 */
async function openAgentCreation(world: StudioWorld) {
  server.use(...worldHandlers(world))
  const app = renderApp(agentUrlOf(world))
  await userEvent.click(
    await screen.findByRole("button", { name: "Switch agent, current agent: Helpful Assistant" }),
  )
  await userEvent.click(
    await screen.findByRole("option", { name: "Create an agent in this workspace" }),
  )
  return app
}

/** Renders the first page of the world's agent, and opens its "More" menu on one of its actions. */
async function openMoreAction(world: StudioWorld, action: string) {
  server.use(...worldHandlers(world))
  const app = renderApp(agentUrlOf(world))
  await userEvent.click(await screen.findByRole("button", { name: "More" }))
  await userEvent.click(await screen.findByRole("menuitem", { name: action }))
  return app
}

describe("the actions on an agent, in its More menu", () => {
  it("joins the More menu and the settings button in one group of the top bar", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const more = await screen.findByRole("button", { name: "More" })
    const group = required(more.closest('[role="group"]'), "the group of the agent's actions")
    // A group is a plain element of the page.
    expect(within(group as HTMLElement).getByRole("button", { name: /Settings/ })).toBe(
      screen.getByRole("button", { name: /Settings/ }),
    )
  })

  it("creates an agent of a type, and opens its page with its settings", async () => {
    const world = buildStudioWorld()
    const { router } = await openAgentCreation(world)
    const dialog = await screen.findByRole("dialog", { name: "New Agent" })

    await userEvent.click(within(dialog).getByRole("button", { name: "Extraction" }))
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Name" }), "Invoice Reader")
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }))

    await waitFor(() =>
      expect(world.createdAgents).toEqual([{ name: "Invoice Reader", type: "extraction" }]),
    )
    const created = required(
      world.agents.find((agent) => agent.name === "Invoice Reader"),
      "the new agent",
    )
    await waitFor(() => expect(router.state.location.pathname).toContain(created.id))
    // A new agent is a draft to write: its settings come next. The panel shows a skeleton while
    // the versions load, then their form in a panel of its own: its first tab says it is there.
    await screen.findByRole("tab", { name: "General" })
    const settings = screen.getByRole("complementary", { name: "Agent Settings" })
    expect(within(settings).getByRole("tab", { name: "General" })).toBeInTheDocument()
    expect(await screen.findByText("Agent created as a draft")).toBeInTheDocument()
  })

  it("refuses a name that is too short", async () => {
    const world = buildStudioWorld()
    await openAgentCreation(world)
    const dialog = await screen.findByRole("dialog", { name: "New Agent" })

    await userEvent.type(within(dialog).getByRole("textbox", { name: "Name" }), "Ab")
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }))

    expect(
      await within(dialog).findByText("Name must be at least 3 characters"),
    ).toBeInTheDocument()
    expect(world.createdAgents).toEqual([])
  })

  it("copies an agent from its draft or its version in production, as the person picks", async () => {
    const world = buildStudioWorld()
    const [agent] = world.agents
    await openMoreAction(world, "Duplicate")
    const dialog = await screen.findByRole("dialog", { name: "Duplicate Agent" })

    expect(within(dialog).getByRole("textbox", { name: "Name" })).toHaveValue(
      "Helpful Assistant (copy)",
    )
    // The draft comes first: it is what the settings show.
    expect(within(dialog).getByRole("radio", { name: /^Draft \(version 3\)/ })).toBeChecked()
    await userEvent.click(within(dialog).getByRole("radio", { name: /^Production \(version 2\)/ }))
    await userEvent.click(within(dialog).getByRole("button", { name: "Duplicate" }))

    await waitFor(() =>
      expect(world.duplicatedAgents).toEqual([
        { agentId: agent?.id, name: "Helpful Assistant (copy)", source: "published" },
      ]),
    )
    expect(await screen.findByText("Agent duplicated as a draft")).toBeInTheDocument()
  })

  it("deletes an agent after a confirmation, and leaves its pages", async () => {
    const world = buildStudioWorld()
    const agentId = required(world.agents[0], "the agent").id
    const { router, queryClient } = await openMoreAction(world, "Delete")
    const confirmation = await screen.findByRole("alertdialog", { name: "Delete Agent" })
    expect(confirmation).toHaveTextContent(
      'Are you sure you want to delete "Helpful Assistant"? This action is irreversible.',
    )

    await userEvent.click(within(confirmation).getByRole("button", { name: "Delete" }))

    await waitFor(() => expect(world.agents).toEqual([]))
    // The person's last agent is gone: the home says so, and offers to create one.
    expect(await screen.findByText("Your workspaces have no agent yet")).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf("/"))
    expect(screen.getByRole("button", { name: "Create Agent" })).toBeInTheDocument()
    // Its queries went with it: a step back in the browser does not show it again.
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .filter((query) => query.queryKey.includes(agentId))
        .map((query) => query.queryKey),
    ).toEqual([])
  })

  it("leaves the creation of an agent to the command center", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    expect(await screen.findByRole("menuitem", { name: "Duplicate" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "New Agent" })).not.toBeInTheDocument()
  })

  it("keeps to what the person may do: no copy without the right to create agents", async () => {
    const world = buildStudioWorld()
    for (const project of world.projects) {
      project.permissions = project.permissions.filter(
        (permission) => permission !== AGENT_CREATE_PERMISSION,
      )
    }
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    expect(await screen.findByRole("menuitem", { name: "Delete" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "Duplicate" })).not.toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "New Agent" })).not.toBeInTheDocument()
  })

  it("leads to the agent's workspace in the Studio, in a new tab", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    const studio = await screen.findByRole("menuitem", { name: /^Studio/ })
    const agent = required(world.agents[0], "the world's agent")
    const project = required(
      world.projects.find((candidate) => candidate.id === agent.projectId),
      "the agent's workspace",
    )
    expect(studio).toHaveAttribute("href", `/studio/o/${project.organizationId}/p/${project.id}`)
    expect(studio).toHaveAttribute("target", "_blank")
  })

  it("leads an evaluator of the workspace to Evaluation, in a new tab", async () => {
    const world = buildStudioWorld()
    // Only the evaluator role of a workspace grants it, never the owner's or the admin's.
    for (const project of world.projects) project.permissions.push(EVALUATION_UI_READ_PERMISSION)
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    const evaluation = await screen.findByRole("menuitem", { name: /^Evaluation/ })
    const agent = required(world.agents[0], "the world's agent")
    const project = required(
      world.projects.find((candidate) => candidate.id === agent.projectId),
      "the agent's workspace",
    )
    expect(evaluation).toHaveAttribute(
      "href",
      `/eval/o/${project.organizationId}/p/${project.id}/${agent.type}`,
    )
    expect(evaluation).toHaveAttribute("target", "_blank")
  })

  it("leaves Evaluation out for a person who is no evaluator of the workspace, an owner too", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    expect(await screen.findByRole("menuitem", { name: /^Studio/ })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: /^Evaluation/ })).not.toBeInTheDocument()
  })

  it("keeps the link to the Studio for a person with nothing else to do there", async () => {
    const world = buildStudioWorld()
    for (const project of world.projects) {
      project.permissions = project.permissions.filter(
        (permission) => permission !== AGENT_CREATE_PERMISSION,
      )
    }
    for (const agent of world.agents) agent.permissions = []
    // An agent never saved is in no other app: the menu has no way out to show either.
    for (const [agentId, versions] of Object.entries(world.agentVersions)) {
      world.agentVersions[agentId] = versions.filter((version) => version.isDraft)
    }
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    expect(await screen.findAllByRole("menuitem")).toHaveLength(1)
    expect(screen.getByRole("menuitem", { name: /^Studio/ })).toBeInTheDocument()
  })
})
