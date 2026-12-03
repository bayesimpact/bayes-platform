import {
  AGENT_CREATE_PERMISSION,
  PROJECT_CREATE_PERMISSION,
  StudioProjectsRoutes,
} from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { activateLocale, detectLocale } from "@/app/i18n"
import { rememberLastAgent } from "@/features/agents"
import { buildProjectAgent } from "@/test/factories/agents.factory"
import {
  buildManyAgentsWorld,
  buildNoAgentWorld,
  buildPendingInvitationsWorld,
  buildSeveralProjectsWorld,
  buildStudioWorld,
  buildTenProjectsWorld,
} from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { agentOf, agentUrlOf, projectUrlOf, routerPathOf } from "@/test/studio-urls"

/** ⌘K on an Apple system, Ctrl+K elsewhere: the keys of both, whichever system runs the tests. */
const COMMAND_CENTER_SHORTCUT = "{Meta>}{Control>}k{/Control}{/Meta}"

/** The world, where the person may create agents in no project. */
function withoutAgentCreation<TWorld extends { projects: { permissions: string[] }[] }>(
  world: TWorld,
): TWorld {
  for (const project of world.projects) {
    project.permissions = project.permissions.filter(
      (permission) => permission !== AGENT_CREATE_PERMISSION,
    )
  }
  return world
}

/**
 * What a tab of the command center shows on screen: its name and its number of agents, without
 * the words only a screen reader reads.
 */
function shownTextOf(tab: HTMLElement): string {
  const shown = tab.cloneNode(true)
  if (!(shown instanceof HTMLElement)) return ""
  for (const readerOnly of shown.querySelectorAll(".sr-only")) readerOnly.remove()
  return shown.textContent
}

/** Shows the workspaces of another organization in the command center, from its menu. */
async function showOrganization(dialog: HTMLElement, from: string, to: string) {
  await userEvent.click(within(dialog).getByRole("button", { name: `Organization: ${from}` }))
  await userEvent.click(await screen.findByRole("menuitemradio", { name: to }))
  await within(dialog).findByRole("button", { name: `Organization: ${to}` })
}

describe("the app's home", () => {
  it("opens the only agent, named in the sidebar, with no switcher and the person's menu", async () => {
    // A person who may create no agent: with one, the command center has nothing to offer.
    const world = withoutAgentCreation(buildStudioWorld())
    server.use(...worldHandlers(world))
    const { router } = renderApp("/playground/")

    // The sidebar names the agent, whose first page is a new playground conversation.
    expect(
      await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf(agentUrlOf(world)))
    expect(screen.queryByRole("button", { name: /Switch agent/ })).not.toBeInTheDocument()
    // At its top, and above the group about the agent at its foot.
    expect(screen.getAllByText("Helpful Assistant")).toHaveLength(2)
    expect(
      await screen.findByRole("button", { name: "Alex Example, menu of alex@example.org" }),
    ).toBeInTheDocument()

    // Once the sidebar is hidden, the bar names the agent.
    await userEvent.click(screen.getByRole("button", { name: "Hide the sidebar" }))
    expect(await screen.findByRole("button", { name: "Show the sidebar" })).toBeInTheDocument()
    expect(screen.getAllByText("Helpful Assistant")).toHaveLength(3)
  })

  it("opens the agent used last for a person with several, with the command center over it", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const helpfulAssistant = world.agents.find((agent) => agent.name === "Helpful Assistant")
    rememberLastAgent(helpfulAssistant?.id ?? "")
    const { router } = renderApp("/playground/")

    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    expect(router.state.location.pathname).toBe(
      routerPathOf(agentUrlOf(world, "Helpful Assistant")),
    )
    /** The headings of the sections of the list, in order: the line that creates an agent has none. */
    const sections = () =>
      within(within(dialog).getByRole("listbox"))
        .getAllByRole("group")
        .flatMap((group) => {
          const id = group.getAttribute("aria-labelledby")
          return id ? [document.getElementById(id)?.textContent] : []
        })
    const options = () =>
      within(dialog)
        .getAllByRole("option")
        .map((option) => option.textContent)
    const tabs = () => within(dialog).getAllByRole("tab").map(shownTextOf)
    // A tab per project of the organization of the agent on screen, each with its number of
    // agents, which a screen reader reads in words.
    expect(tabs()).toEqual(["Pricing2"])
    expect(within(dialog).getByRole("tab", { name: /^Pricing\s*2 agents$/ })).toBeInTheDocument()
    // With one tab, the foot names its one digit.
    expect(within(dialog).getByText("1", { selector: "kbd" })).toBeInTheDocument()
    // The list opens on the project of the agent on screen, by type.
    expect(within(dialog).getByRole("tab", { name: /^Pricing/ })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    expect(sections()).toEqual(["Conversation agents", "Extraction agents"])
    // The last line creates one more agent in the workspace, for a person who may.
    expect(options()).toEqual([
      "Helpful AssistantCurrent",
      "Document Reader",
      "Create an agent in this workspace",
    ])
    // The other organization is a choice away, with its projects, without the one the person
    // only reads.
    await showOrganization(dialog, "Product", "Operations")

    expect(tabs()).toEqual(["Onboarding1"])
    expect(sections()).toEqual(["Conversation agents"])
    expect(options()).toEqual(["Writing Helper", "Create an agent in this workspace"])
    expect(within(dialog).queryByText("Support Assistant")).not.toBeInTheDocument()

    // Closing it keeps the agent, and a reload does not bring the dialog back.
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await waitFor(() => expect(router.state.location.search).toEqual({}))
    expect(router.state.location.pathname).toBe(
      routerPathOf(agentUrlOf(world, "Helpful Assistant")),
    )
  })

  it("searches a project in the command center the home opens, and opens an agent with Enter", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp("/playground/")

    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    await userEvent.type(
      within(dialog).getByRole("combobox", { name: "Search an agent" }),
      "pricing",
    )
    expect(
      within(dialog)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Helpful Assistant", "Document Reader"])

    await userEvent.keyboard("{Enter}")

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(agentUrlOf(world, "Helpful Assistant")),
      ),
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("switches agent from the button at the top of the sidebar", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Writing Helper"))

    await userEvent.click(
      await screen.findByRole("button", { name: "Switch agent, current agent: Writing Helper" }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    // The list holds the agents of one project: the one of another organization is a choice
    // away.
    expect(within(dialog).queryByRole("option", { name: /Document Reader/ })).toBeNull()
    await showOrganization(dialog, "Operations", "Product")
    await userEvent.click(within(dialog).getByRole("option", { name: /Document Reader/ }))

    await waitFor(() =>
      // An extraction agent opens on a new extraction.
      expect(router.state.location.pathname).toBe(
        `${routerPathOf(agentUrlOf(world, "Document Reader"))}/extraction`,
      ),
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("opens on the tab of the agents opened last, the one on screen first, with several projects", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const idOf = (name: string) => world.agents.find((agent) => agent.name === name)?.id ?? ""
    rememberLastAgent(idOf("Document Reader"))
    rememberLastAgent(idOf("Writing Helper"))
    const { router } = renderApp(agentUrlOf(world, "Helpful Assistant"))

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Switch agent, current agent: Helpful Assistant",
      }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    const options = () =>
      within(dialog)
        .getAllByRole("option")
        .map((option) => option.textContent)
    // The first tab, before the projects, and the one the list opens on.
    expect(within(dialog).getAllByRole("tab").map(shownTextOf)).toEqual(["Recent", "Pricing2"])
    expect(within(dialog).getByRole("tab", { name: "Recent" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    // The agent on screen first, since it is the newest, and the project of each, whatever its
    // organization.
    expect(options()).toEqual([
      "Helpful AssistantPricing · ProductCurrent",
      "Writing HelperOnboarding · Operations",
      "Document ReaderPricing · Product",
    ])
    // A project's tab holds its agents alone, and a search looks in every project.
    await userEvent.click(within(dialog).getByRole("tab", { name: /^Pricing/ }))
    expect(options()).toEqual([
      "Helpful AssistantCurrent",
      "Document Reader",
      "Create an agent in this workspace",
    ])
    const search = within(dialog).getByRole("combobox", { name: "Search an agent" })
    await userEvent.type(search, "writing")
    expect(options()).toEqual(["Writing Helper"])
    await userEvent.clear(search)
    await userEvent.click(within(dialog).getByRole("tab", { name: "Recent" }))
    await userEvent.click(within(dialog).getByRole("option", { name: /Writing Helper/ }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(agentUrlOf(world, "Writing Helper")),
      ),
    )
  })

  it("lists the workspace of the agent on screen first in a search typed on the Recent tab", async () => {
    const world = buildManyAgentsWorld()
    server.use(...worldHandlers(world))
    rememberLastAgent(agentOf(world, "Quote Reader").id)
    rememberLastAgent(agentOf(world, "Support Assistant").id)
    renderApp(agentUrlOf(world, "Writing Helper"))

    await userEvent.click(
      await screen.findByRole("button", { name: "Switch agent, current agent: Writing Helper" }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    expect(within(dialog).getByRole("tab", { name: "Recent" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await userEvent.type(
      within(dialog).getByRole("combobox", { name: "Search an agent" }),
      "assistant",
    )

    // Onboarding, the workspace of Writing Helper, first, then the others in their order, which
    // starts with Billing.
    expect(
      within(within(dialog).getByRole("listbox"))
        .getAllByRole("group")
        .map((group) => {
          const id = group.getAttribute("aria-labelledby")
          return id ? document.getElementById(id)?.textContent : undefined
        }),
    ).toEqual([
      "Onboarding · Operations · Conversation agents",
      "Billing · Operations · Conversation agents",
      "Pricing · Product · Conversation agents",
      "Help center · Support · Conversation agents",
    ])
  })

  it("keeps the arrows on the list after a click on a tab", async () => {
    const world = buildManyAgentsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Writing Helper"))

    await userEvent.click(
      await screen.findByRole("button", { name: "Switch agent, current agent: Writing Helper" }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    await userEvent.click(within(dialog).getByRole("tab", { name: /^Billing/ }))

    // The search takes the keys again, on the first line of the tab: the arrows move in the
    // list, and Enter opens the agent.
    expect(within(dialog).getByRole("combobox", { name: "Search an agent" })).toHaveFocus()
    await waitFor(() =>
      expect(within(dialog).getByRole("option", { selected: true })).toHaveTextContent(
        "Billing Assistant",
      ),
    )
    await userEvent.keyboard("{ArrowDown}{Enter}")

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `${routerPathOf(agentUrlOf(world, "Invoice Reader"))}/extraction`,
      ),
    )
  })

  it("chooses the organization whose workspaces the tabs are, and keeps the keys in the search", async () => {
    const world = buildManyAgentsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Writing Helper"))

    await userEvent.click(
      await screen.findByRole("button", { name: "Switch agent, current agent: Writing Helper" }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    const tabs = () => within(dialog).getAllByRole("tab").map(shownTextOf)
    const search = within(dialog).getByRole("combobox", { name: "Search an agent" })
    // The organization of the agent on screen first, with its workspaces alone.
    expect(tabs()).toEqual(["Billing2", "Onboarding4"])

    await showOrganization(dialog, "Operations", "Support")

    // Its workspaces, the first one shown, and the search takes the keys again.
    expect(tabs()).toEqual(["Feedback2", "Help center3"])
    expect(within(dialog).getByRole("tab", { selected: true })).toHaveTextContent("Feedback")
    await waitFor(() => expect(search).toHaveFocus())
    // A search still looks in every organization, and names where each agent is.
    await userEvent.type(search, "quote")
    expect(
      within(dialog)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Quote Reader"])
    expect(
      within(dialog).getByRole("group", { name: "Pricing · Product · Extraction agents" }),
    ).toBeInTheDocument()
    await userEvent.clear(search)
    await userEvent.keyboard("{Enter}")

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(agentUrlOf(world, "Summary Writer")),
      ),
    )
  })

  it("offers no choice of organization to a person of one organization", async () => {
    const world = buildTenProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Switch agent, current agent: Helpful Assistant",
      }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    expect(within(dialog).getAllByRole("tab")).toHaveLength(10)
    expect(within(dialog).queryByRole("button", { name: /^Organization/ })).toBeNull()
    // The digits stop at 9, past which the keyboard has none.
    expect(within(dialog).getByText("1–9")).toBeInTheDocument()
  })

  it("changes tab with Tab, Shift+Tab and the digits, which a search takes back", async () => {
    const world = buildManyAgentsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Writing Helper"))

    await userEvent.click(
      await screen.findByRole("button", { name: "Switch agent, current agent: Writing Helper" }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    const shown = () => shownTextOf(within(dialog).getByRole("tab", { selected: true }))
    const search = within(dialog).getByRole("combobox", { name: "Search an agent" })
    expect(shown()).toBe("Onboarding4")

    const organizationMenu = within(dialog).getByRole("button", {
      name: "Organization: Operations",
    })
    // To the right, around the end: the row starts with the choice of the organization, which
    // the keyboard reaches this way, then come the tabs.
    await userEvent.keyboard("{Tab}")
    expect(organizationMenu).toHaveFocus()
    expect(shown()).toBe("Onboarding4")
    await userEvent.keyboard("{Tab}")
    expect(shown()).toBe("Billing2")
    // A tab gives the keys back to the search, so the arrows still move in the list.
    expect(search).toHaveFocus()
    await userEvent.keyboard("{Tab}")
    expect(shown()).toBe("Onboarding4")
    // To the left, and around the start.
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    expect(shown()).toBe("Billing2")
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    expect(organizationMenu).toHaveFocus()
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    expect(shown()).toBe("Onboarding4")
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    expect(shown()).toBe("Billing2")
    expect(search).toHaveFocus()
    // The foot names the digits while they open a tab.
    expect(within(dialog).getByText("1–2")).toBeInTheDocument()

    await userEvent.keyboard("2")
    expect(shown()).toBe("Onboarding4")
    expect(search).toHaveValue("")
    // Past the last tab, a digit is a letter like another: it starts a search, and digits
    // are letters from then on.
    await userEvent.keyboard("9")
    expect(search).toHaveValue("9")
    await userEvent.keyboard("2")
    expect(search).toHaveValue("92")
    expect(within(dialog).queryByText("1–2")).toBeNull()
  })

  it("reaches the button that creates a workspace with Tab, and opens its dialog with Enter", async () => {
    const world = buildTenProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Switch agent, current agent: Helpful Assistant",
      }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    const shown = () => shownTextOf(within(dialog).getByRole("tab", { selected: true }))
    // Pricing is the eighth of ten tabs: to the left from the first one, the row ends with
    // the button.
    expect(shown()).toBe("Pricing3")
    await userEvent.keyboard("1{Shift>}{Tab}{/Shift}")
    expect(within(dialog).getByRole("button", { name: "New workspace" })).toHaveFocus()
    expect(shown()).toBe("Billing2")

    await userEvent.keyboard("{Enter}")

    expect(await screen.findByRole("dialog", { name: "Create workspace" })).toBeInTheDocument()
  })

  it("gives the command center to a person with a single agent who may create a workspace", async () => {
    const world = buildStudioWorld()
    const [organization] = world.organizations
    if (!organization) throw new Error("The main world has an organization")
    organization.permissions = [PROJECT_CREATE_PERMISSION]
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Switch agent, current agent: Helpful Assistant",
      }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    expect(within(dialog).getByRole("button", { name: "New workspace" })).toBeInTheDocument()
  })

  it("creates a workspace from the end of the tabs, in the organization they are of", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Writing Helper"))

    await userEvent.click(
      await screen.findByRole("button", { name: "Switch agent, current agent: Writing Helper" }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    // A member of Operations creates no workspace there; an admin of Product does.
    expect(within(dialog).queryByRole("button", { name: "New workspace" })).toBeNull()
    await showOrganization(dialog, "Operations", "Product")
    await userEvent.click(within(dialog).getByRole("button", { name: "New workspace" }))

    // Its dialog takes the place of the command center, and names the organization.
    const creation = await screen.findByRole("dialog", { name: "Create workspace" })
    expect(screen.queryByRole("dialog", { name: "Switch agent" })).toBeNull()
    expect(within(creation).getByText("Create a new workspace for Product")).toBeInTheDocument()
    await userEvent.click(within(creation).getByRole("button", { name: "Create" }))
    expect(await within(creation).findByText("Workspace name is required")).toBeInTheDocument()
    expect(world.projects.map((project) => project.name)).not.toContain("Partner portal")
    await userEvent.type(within(creation).getByRole("textbox", { name: "Name" }), "Partner portal")
    await userEvent.click(within(creation).getByRole("button", { name: "Create" }))

    // Its page opens, which offers its first agent.
    expect(await screen.findByText("Partner portal has no agent yet")).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf(projectUrlOf(world, "Partner portal")))
    expect(await screen.findByText("Workspace created")).toBeInTheDocument()
    expect(screen.queryByRole("dialog", { name: "Create workspace" })).toBeNull()
  })

  it("says so when a workspace cannot be created, and keeps its dialog", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Switch agent, current agent: Helpful Assistant",
      }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    await userEvent.click(within(dialog).getByRole("button", { name: "New workspace" }))
    const creation = await screen.findByRole("dialog", { name: "Create workspace" })
    // The person lost the right meanwhile: the API refuses.
    for (const organization of world.organizations) organization.permissions = []
    await userEvent.type(within(creation).getByRole("textbox", { name: "Name" }), "Partner portal")
    await userEvent.click(within(creation).getByRole("button", { name: "Create" }))

    expect(await screen.findByText("Workspace creation failed")).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "Create workspace" })).toBeInTheDocument()
  })

  it("keeps the dialog of a workspace open while its creation is on its way", async () => {
    const world = buildSeveralProjectsWorld()
    // An answer that waits, so the dialog is seen while the creation runs.
    let answer = () => {}
    const waiting = new Promise<void>((resolve) => {
      answer = resolve
    })
    server.use(
      mockRoute(StudioProjectsRoutes.createOne, async () => {
        await waiting
        return { id: crypto.randomUUID() }
      }),
      ...worldHandlers(world),
    )
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Switch agent, current agent: Helpful Assistant",
      }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    await userEvent.click(within(dialog).getByRole("button", { name: "New workspace" }))
    const creation = await screen.findByRole("dialog", { name: "Create workspace" })
    await userEvent.type(within(creation).getByRole("textbox", { name: "Name" }), "Partner portal")
    await userEvent.click(within(creation).getByRole("button", { name: "Create" }))

    // Escape would leave the person without the answer: the dialog stays, with no way to close it.
    await waitFor(() =>
      expect(within(creation).getByRole("button", { name: "Create" })).toBeDisabled(),
    )
    await userEvent.keyboard("{Escape}")
    expect(screen.getByRole("dialog", { name: "Create workspace" })).toBeInTheDocument()
    expect(within(creation).queryByRole("button", { name: "Close" })).toBeNull()

    answer()
    expect(await screen.findByText("Workspace created")).toBeInTheDocument()
  })

  it("offers to create a workspace with no tab to a person with one workspace", async () => {
    const world = buildStudioWorld()
    const [organization] = world.organizations
    const [project] = world.projects
    if (!organization || !project) throw new Error("The main world has a project")
    organization.permissions = [PROJECT_CREATE_PERMISSION]
    world.agents.push(buildProjectAgent(project, { name: "Writing Helper" }))
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Switch agent, current agent: Helpful Assistant",
      }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    expect(within(dialog).queryByRole("tab")).toBeNull()
    expect(within(dialog).getByRole("button", { name: "New workspace" })).toBeInTheDocument()
  })

  it("creates an agent in the workspace its tab shows, from the last line of the tab", async () => {
    const world = buildManyAgentsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Writing Helper"))

    await userEvent.click(
      await screen.findByRole("button", { name: "Switch agent, current agent: Writing Helper" }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    await userEvent.click(within(dialog).getByRole("tab", { name: /^Billing/ }))
    await userEvent.click(
      within(dialog).getByRole("option", { name: "Create an agent in this workspace" }),
    )

    // The dialog that creates an agent takes the place of the command center.
    const creation = await screen.findByRole("dialog", { name: "New Agent" })
    expect(screen.queryByRole("dialog", { name: "Switch agent" })).toBeNull()
    await userEvent.type(within(creation).getByRole("textbox", { name: "Name" }), "Refund Helper")
    await userEvent.click(within(creation).getByRole("button", { name: "Create" }))

    const billing = world.projects.find((project) => project.name === "Billing")
    await waitFor(() =>
      expect(world.agents.find((agent) => agent.name === "Refund Helper")?.projectId).toBe(
        billing?.id,
      ),
    )
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(routerPathOf(agentUrlOf(world, "Refund Helper"))),
    )
  })

  it("offers no new agent in a search, nor in a workspace where the person may create none", async () => {
    const world = buildManyAgentsWorld()
    const onboarding = world.projects.find((project) => project.name === "Onboarding")
    if (!onboarding) throw new Error("The world has an Onboarding workspace")
    onboarding.permissions = onboarding.permissions.filter(
      (permission) => permission !== AGENT_CREATE_PERMISSION,
    )
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Writing Helper"))

    await userEvent.click(
      await screen.findByRole("button", { name: "Switch agent, current agent: Writing Helper" }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    const newAgent = () =>
      within(dialog).queryByRole("option", { name: "Create an agent in this workspace" })
    // Onboarding, the tab of the agent on screen, gives the person no right to create one.
    expect(within(dialog).getByRole("tab", { selected: true })).toHaveTextContent("Onboarding")
    expect(newAgent()).toBeNull()
    await userEvent.click(within(dialog).getByRole("tab", { name: /^Billing/ }))
    expect(newAgent()).not.toBeNull()
    // A search mixes the workspaces: the line would not say which one.
    await userEvent.type(
      within(dialog).getByRole("combobox", { name: "Search an agent" }),
      "assistant",
    )
    expect(newAgent()).toBeNull()
  })

  it("shows no tab of recent agents while only the agent on screen was opened", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Switch agent, current agent: Helpful Assistant",
      }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    expect(within(dialog).queryByRole("tab", { name: "Recent" })).not.toBeInTheDocument()
    expect(within(dialog).getByRole("tab", { name: /^Pricing/ })).toHaveAttribute(
      "aria-selected",
      "true",
    )
  })

  it("opens the command center with its shortcut, and says so when no agent matches", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Writing Helper"))
    expect(
      await screen.findByRole("heading", { name: "Try Writing Helper in the playground" }),
    ).toBeInTheDocument()

    await userEvent.keyboard(COMMAND_CENTER_SHORTCUT)
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    await userEvent.type(within(dialog).getByRole("combobox", { name: "Search an agent" }), "zzz")

    expect(await within(dialog).findByText("No agent matches this search.")).toBeInTheDocument()
    expect(within(dialog).queryByRole("option")).not.toBeInTheDocument()
  })

  it("gives the command center to a person with a single agent who may create another", async () => {
    server.use(...worldHandlers(buildStudioWorld()))
    renderApp("/playground/")

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Switch agent, current agent: Helpful Assistant",
      }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })

    // The agent, then the way to a second one: the agent's menu no longer has it.
    expect(
      within(dialog)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Helpful AssistantCurrent", "Create an agent in this workspace"])
    // One agent has nothing to search: the list shows alone, and takes the keys.
    expect(within(dialog).queryByRole("combobox", { name: "Search an agent" })).toBeNull()
    await waitFor(() =>
      expect(within(dialog).getByRole("listbox").closest("[cmdk-root]")).toHaveFocus(),
    )
    await userEvent.keyboard("{ArrowDown}{Enter}")

    expect(await screen.findByRole("dialog", { name: "New Agent" })).toBeInTheDocument()
  })

  it("gives no command center to a person with a single agent who may create none", async () => {
    server.use(...worldHandlers(withoutAgentCreation(buildStudioWorld())))
    renderApp("/playground/")
    expect(
      await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()

    await userEvent.keyboard(COMMAND_CENTER_SHORTCUT)

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Switch agent/ })).not.toBeInTheDocument()
  })

  it("says so when the person's projects have no agent", async () => {
    server.use(...worldHandlers(buildNoAgentWorld()))
    renderApp("/playground/")

    expect(await screen.findByText("Your workspaces have no agent yet")).toBeInTheDocument()
    // The logo leads back to the platform's home, outside this app.
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute(
      "href",
      "/onboarding",
    )
  })
})

describe("the app's languages", () => {
  it.each([
    ["fr", "Vos espaces de travail n'ont pas encore d'agent"],
    ["de", "Ihre Arbeitsbereiche haben noch keinen Agenten"],
    ["it", "I tuoi spazi di lavoro non hanno ancora agenti"],
    ["es", "Sus espacios de trabajo aún no tienen ningún agente"],
    ["pl", "Twoje przestrzenie robocze nie mają jeszcze agentów"],
  ] as const)("shows in its other languages (%s)", async (locale, message) => {
    await activateLocale(locale)
    server.use(...worldHandlers(buildNoAgentWorld()))
    renderApp("/playground/")

    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it("offers its languages in the user menu, each in its own name", async () => {
    server.use(...worldHandlers(buildStudioWorld()))
    renderApp("/playground/")

    await userEvent.click(
      await screen.findByRole("button", { name: "Alex Example, menu of alex@example.org" }),
    )

    // The languages are in a sub-menu of the person's menu.
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: /^Language/,
      }),
    )
    const languages = await screen.findAllByRole("menuitemradio")
    expect(languages.map((language) => language.textContent)).toEqual([
      "English",
      "Français",
      "Deutsch",
      "Italiano",
      "Español",
      "Polski",
    ])
  })

  it("switches to the language the person chooses, and keeps it for the next visit", async () => {
    server.use(...worldHandlers(buildNoAgentWorld()))
    renderApp("/playground/")

    await userEvent.click(
      await screen.findByRole("button", { name: "Alex Example, menu of alex@example.org" }),
    )
    // The languages are in a sub-menu of the person's menu.
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: /^Language/,
      }),
    )
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Polski" }))

    expect(
      await screen.findByText("Twoje przestrzenie robocze nie mają jeszcze agentów"),
    ).toBeInTheDocument()
    expect(detectLocale()).toBe("pl")
  })

  it("opens in the first of the browser's languages it speaks", () => {
    const browserLanguages = vi.spyOn(navigator, "languages", "get")
    browserLanguages.mockReturnValue(["nl-NL", "es-ES", "en-US"])

    try {
      expect(detectLocale()).toBe("es")
    } finally {
      browserLanguages.mockRestore()
    }
  })
})

describe("the URLs of a project and an agent", () => {
  it("opens a project's agent from the project's URL", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const onboarding = world.projects.find((project) => project.name === "Onboarding")
    const { router } = renderApp(`/playground/o/${onboarding?.organizationId}/p/${onboarding?.id}`)

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(agentUrlOf(world, "Writing Helper")),
      ),
    )
  })

  it("opens the command center over a project's agent, where the other apps' menus lead", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const pricing = world.projects.find((project) => project.name === "Pricing")
    const { router } = renderApp(`/playground/o/${pricing?.organizationId}/p/${pricing?.id}`)

    expect(await screen.findByRole("dialog", { name: "Switch agent" })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      routerPathOf(agentUrlOf(world, "Helpful Assistant")),
    )
  })

  it("opens a project's only agent with no command center when the person has no other", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const [project] = world.projects
    renderApp(`/playground/o/${project?.organizationId}/p/${project?.id}`)

    expect(
      await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("finds no agent of a project that does not open its Studio", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Support Assistant"))

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })
})

describe("the invitations", () => {
  it("open from the envelope of the sidebar, and an accepted one leaves the list", async () => {
    const world = buildPendingInvitationsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "2 pending invitations" }))
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText(/Agent · Support · Product/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Workspace · Onboarding · Operations/)).toBeInTheDocument()

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Accept the invitation to Support Assistant" }),
    )

    expect(await screen.findByText("You joined Support Assistant.")).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "1 pending invitation" })).toBeInTheDocument()
  })

  it("can be declined, and the envelope goes with the last one", async () => {
    const world = buildPendingInvitationsWorld()
    world.myInvitations = world.myInvitations.filter(
      (invitation) => invitation.targetType === "project",
    )
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "1 pending invitation" }))
    const dialog = await screen.findByRole("dialog")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Decline the invitation to Onboarding" }),
    )

    expect(
      await screen.findByText("You declined the invitation to Onboarding."),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /pending invitation/ })).not.toBeInTheDocument(),
    )
    expect(world.myInvitations).toEqual([])
  })
})
