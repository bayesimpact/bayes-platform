import {
  PROJECT_READ_PERMISSION,
  STUDIO_UI_READ_PERMISSION,
} from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildMyProject } from "@/test/factories/projects.factory"
import {
  buildAgentSettingsWorld,
  buildEmptyProjectWorld,
  buildNoAgentWorld,
  buildSeveralProjectsWorld,
} from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf, projectUrlOf, routerPathOf } from "@/test/studio-urls"

/** The headings of the sections of the command center, in order. */
/** The headings of the sections of the command center: the line that creates an agent has none. */
const sectionsOf = (dialog: HTMLElement) =>
  within(dialog)
    .getAllByRole("group")
    .flatMap((group) => {
      const id = group.getAttribute("aria-labelledby")
      return id ? [document.getElementById(id)?.textContent] : []
    })

describe("the page of a project with no agent", () => {
  it("names the project, and creates its first agent there", async () => {
    const world = buildEmptyProjectWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(projectUrlOf(world, "Onboarding"))

    expect(await screen.findByText("Onboarding has no agent yet")).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf(projectUrlOf(world, "Onboarding")))

    await userEvent.click(screen.getByRole("button", { name: "Create Agent" }))
    const dialog = await screen.findByRole("dialog", { name: "New Agent" })
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Name" }), "Writing Helper")
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }))

    await waitFor(() =>
      expect(world.createdAgents).toEqual([{ name: "Writing Helper", type: "conversation" }]),
    )
    // The agent is the project's, and its page opens with its settings.
    const onboarding = required(
      world.projects.find((project) => project.name === "Onboarding"),
      "the project with no agent",
    )
    expect(world.agents.at(-1)?.projectId).toBe(onboarding.id)
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(agentUrlOf(world, "Writing Helper")),
      ),
    )
    // The panel shows a skeleton while the versions load, then their form in a panel of its own:
    // its first tab says it is there.
    await screen.findByRole("tab", { name: "General" })
    const settings = screen.getByRole("complementary", { name: "Agent Settings" })
    expect(within(settings).getByRole("tab", { name: "General" })).toBeInTheDocument()
  })

  it("offers no creation to a person who may not create agents in the project", async () => {
    const world = buildEmptyProjectWorld()
    const [organization] = world.organizations
    world.projects.push(
      buildMyProject(required(organization, "the organization"), {
        name: "Help desk",
        permissions: [PROJECT_READ_PERMISSION, STUDIO_UI_READ_PERMISSION],
      }),
    )
    server.use(...worldHandlers(world))
    renderApp(projectUrlOf(world, "Help desk"))

    expect(await screen.findByText("Help desk has no agent yet")).toBeInTheDocument()
    expect(
      screen.getByText("When an agent is created in this workspace, it appears here."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Create Agent" })).not.toBeInTheDocument()
  })

  it("is listed in the command center after the agents, which opens it", async () => {
    const world = buildEmptyProjectWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    // One agent and one project with no agent are two places to go: the switcher shows, and
    // names the project of the agent, since the person has another.
    const switcher = await screen.findByRole("button", {
      name: "Switch agent, current agent: Helpful Assistant",
    })
    expect(within(switcher).getByText("Pricing")).toBeInTheDocument()
    await userEvent.click(switcher)
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    // The project with no agent has its tab, which offers to create its first agent there.
    expect(sectionsOf(dialog)).toEqual(["Conversation agents"])
    await userEvent.click(within(dialog).getByRole("tab", { name: "Onboarding 0 agents" }))
    expect(sectionsOf(dialog)).toEqual(["Onboarding has no agent yet"])
    await userEvent.click(
      within(dialog).getByRole("option", { name: "Create an agent in this workspace" }),
    )

    // The dialog that creates an agent takes the place of the command center.
    const creation = await screen.findByRole("dialog", { name: "New Agent" })
    expect(screen.queryByRole("dialog", { name: "Switch agent" })).not.toBeInTheDocument()
    await userEvent.type(within(creation).getByRole("textbox", { name: "Name" }), "Welcome Guide")
    await userEvent.click(within(creation).getByRole("button", { name: "Create" }))

    await waitFor(() =>
      expect(world.createdAgents).toEqual([{ name: "Welcome Guide", type: "conversation" }]),
    )
    const created = required(
      world.agents.find((agent) => agent.name === "Welcome Guide"),
      "the new agent",
    )
    expect(created.projectId).toBe(
      required(
        world.projects.find((project) => project.name === "Onboarding"),
        "the project",
      ).id,
    )
    await waitFor(() => expect(router.state.location.pathname).toContain(created.id))
  })

  it("leaves the project unnamed in the switcher of a person with a single project", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const switcher = await screen.findByRole("button", { name: /^Switch agent, current agent:/ })
    expect(world.projects).toHaveLength(1)
    expect(
      within(switcher).queryByText(required(world.projects[0], "the project").name),
    ).not.toBeInTheDocument()
  })

  it("leads back to an agent through the command center, where a search finds the project", async () => {
    const world = buildEmptyProjectWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(projectUrlOf(world, "Onboarding"))

    await userEvent.click(await screen.findByRole("button", { name: "Switch agent" }))
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    // The list opens on the project on screen, which is the current one.
    expect(
      within(dialog)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Create an agent in this workspace"])
    await userEvent.type(
      within(dialog).getByRole("combobox", { name: "Search an agent" }),
      "onboarding",
    )
    expect(
      within(dialog)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["OnboardingCurrent"])

    // A search looks in every project: the agent of the other one is one word away.
    const search = within(dialog).getByRole("combobox", { name: "Search an agent" })
    await userEvent.clear(search)
    await userEvent.type(search, "helpful")
    await userEvent.click(within(dialog).getByRole("option", { name: /Helpful Assistant/ }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(routerPathOf(agentUrlOf(world))),
    )
  })

  it("is not found for a project that does not open its Studio, or that the person does not hold", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(projectUrlOf(world, "Help desk"))

    expect(await screen.findByText("Page not found")).toBeInTheDocument()

    const [organization] = world.organizations
    await router.navigate({
      to: "/o/$organizationId/p/$projectId",
      params: { organizationId: organization?.id ?? "", projectId: crypto.randomUUID() },
    })
    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })
})

describe("the home of a person whose projects have no agent", () => {
  it("opens the page of a project when there are several, with the others one click away", async () => {
    const world = buildNoAgentWorld()
    const [organization] = world.organizations
    world.projects.push(
      buildMyProject(required(organization, "the organization"), { name: "Onboarding" }),
    )
    server.use(...worldHandlers(world))
    const { router } = renderApp("/playground/")

    // The first project by name, which names where the first agent goes.
    expect(await screen.findByText("Onboarding has no agent yet")).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf(projectUrlOf(world, "Onboarding")))

    await userEvent.click(screen.getByRole("button", { name: "Switch agent" }))
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    expect(sectionsOf(dialog)).toEqual(["Onboarding has no agent yet"])
    // The other project is a search away: its line opens its page.
    await userEvent.type(
      within(dialog).getByRole("combobox", { name: "Search an agent" }),
      "pricing",
    )
    expect(sectionsOf(dialog)).toEqual(["Workspaces with no agent"])
    await userEvent.click(within(dialog).getByRole("option", { name: /Pricing/ }))

    expect(await screen.findByText("Pricing has no agent yet")).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf(projectUrlOf(world, "Pricing")))
  })

  it("stays on the home with a single project, with no command center", async () => {
    const world = buildNoAgentWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp("/playground/")

    expect(await screen.findByText("Your workspaces have no agent yet")).toBeInTheDocument()
    expect(router.state.location.pathname).toBe("/")
    expect(screen.getByRole("button", { name: "Create Agent" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Switch agent" })).not.toBeInTheDocument()
  })
})
