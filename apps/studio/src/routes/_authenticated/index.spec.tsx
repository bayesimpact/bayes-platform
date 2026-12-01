import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { activateLocale, detectLocale } from "@/app/i18n"
import { rememberLastAgent } from "@/features/agents"
import {
  buildNoAgentWorld,
  buildPendingInvitationsWorld,
  buildSeveralProjectsWorld,
  buildStudioWorld,
} from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { agentUrlOf, routerPathOf } from "@/test/studio-urls"

/** ⌘K on an Apple system, Ctrl+K elsewhere: the keys of both, whichever system runs the tests. */
const COMMAND_CENTER_SHORTCUT = "{Meta>}{Control>}k{/Control}{/Meta}"

describe("the app's home", () => {
  it("opens the only agent, named in the sidebar, with no switcher and the person's menu", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp("/studio/")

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
    const { router } = renderApp("/studio/")

    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    expect(router.state.location.pathname).toBe(
      routerPathOf(agentUrlOf(world, "Helpful Assistant")),
    )
    /** The headings of the sections of the list, in order. */
    const sections = () =>
      within(dialog)
        .getAllByRole("group")
        .map((group) => group.getAttribute("aria-labelledby"))
        .map((id) => (id ? document.getElementById(id)?.textContent : null))
    const options = () =>
      within(dialog)
        .getAllByRole("option")
        .map((option) => option.textContent)
    // A tab per project, Operations before Product, each with its number of agents, without the
    // project the person only reads.
    expect(
      within(dialog)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["Onboarding · Operations1", "Pricing · Product2"])
    // The list opens on the project of the agent on screen, by type.
    expect(within(dialog).getByRole("tab", { name: /^Pricing/ })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    expect(sections()).toEqual(["Conversation agents", "Extraction agents"])
    expect(options()).toEqual(["Helpful AssistantCurrent", "Document Reader"])
    await userEvent.click(within(dialog).getByRole("tab", { name: /^Onboarding/ }))

    expect(sections()).toEqual(["Conversation agents"])
    expect(options()).toEqual(["Writing Helper"])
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
    const { router } = renderApp("/studio/")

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
    // The list holds the agents of one project: another project is a tab away.
    expect(within(dialog).queryByRole("option", { name: /Document Reader/ })).toBeNull()
    await userEvent.click(within(dialog).getByRole("tab", { name: /^Pricing/ }))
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
    expect(
      within(dialog)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["Recent", "Onboarding · Operations1", "Pricing · Product2"])
    expect(within(dialog).getByRole("tab", { name: "Recent" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    // The agent on screen first, since it is the newest, and the project of each.
    expect(options()).toEqual([
      "Helpful AssistantPricing · ProductCurrent",
      "Writing HelperOnboarding · Operations",
      "Document ReaderPricing · Product",
    ])
    // A project's tab holds its agents alone, and a search looks in every project.
    await userEvent.click(within(dialog).getByRole("tab", { name: /^Onboarding/ }))
    expect(options()).toEqual(["Writing Helper"])
    const search = within(dialog).getByRole("combobox", { name: "Search an agent" })
    await userEvent.type(search, "reader")
    expect(options()).toEqual(["Document Reader"])
    await userEvent.clear(search)
    await userEvent.click(within(dialog).getByRole("tab", { name: "Recent" }))
    await userEvent.click(within(dialog).getByRole("option", { name: /Writing Helper/ }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(agentUrlOf(world, "Writing Helper")),
      ),
    )
  })

  it("keeps the arrows on the list after a click on a tab", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Writing Helper"))

    await userEvent.click(
      await screen.findByRole("button", { name: "Switch agent, current agent: Writing Helper" }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    await userEvent.click(within(dialog).getByRole("tab", { name: /^Pricing/ }))

    // The search takes the keys again: the arrows move in the list, and Enter opens the agent.
    expect(within(dialog).getByRole("combobox", { name: "Search an agent" })).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}{Enter}")

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `${routerPathOf(agentUrlOf(world, "Document Reader"))}/extraction`,
      ),
    )
  })

  it("changes tab with Tab, Shift+Tab and the digits, which a search takes back", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Writing Helper"))

    await userEvent.click(
      await screen.findByRole("button", { name: "Switch agent, current agent: Writing Helper" }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    const shown = () => within(dialog).getByRole("tab", { selected: true }).textContent
    const search = within(dialog).getByRole("combobox", { name: "Search an agent" })
    expect(shown()).toBe("Onboarding · Operations1")

    // To the right, and around the end; to the left, and around the start.
    await userEvent.keyboard("{Tab}")
    expect(shown()).toBe("Pricing · Product2")
    await userEvent.keyboard("{Tab}")
    expect(shown()).toBe("Onboarding · Operations1")
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    expect(shown()).toBe("Pricing · Product2")
    // The search keeps the keys, so the arrows still move in the list.
    expect(search).toHaveFocus()

    await userEvent.keyboard("1")
    expect(shown()).toBe("Onboarding · Operations1")
    expect(search).toHaveValue("")
    // Past the last tab, a digit is a letter like another: it starts a search, and digits
    // are letters from then on.
    await userEvent.keyboard("9")
    expect(search).toHaveValue("9")
    await userEvent.keyboard("2")
    expect(search).toHaveValue("92")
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

  it("gives no command center to a person with a single agent", async () => {
    server.use(...worldHandlers(buildStudioWorld()))
    renderApp("/studio/")
    expect(
      await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()

    await userEvent.keyboard(COMMAND_CENTER_SHORTCUT)

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Switch agent/ })).not.toBeInTheDocument()
  })

  it("says so when the person's projects have no agent", async () => {
    server.use(...worldHandlers(buildNoAgentWorld()))
    renderApp("/studio/")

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
    renderApp("/studio/")

    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it("offers its languages in the user menu, each in its own name", async () => {
    server.use(...worldHandlers(buildStudioWorld()))
    renderApp("/studio/")

    await userEvent.click(
      await screen.findByRole("button", { name: "Alex Example, menu of alex@example.org" }),
    )

    // The languages are in a sub-menu of the person's menu.
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: /^(Language|Langue|Sprache|Lingua|Idioma|Język)/,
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
    renderApp("/studio/")

    await userEvent.click(
      await screen.findByRole("button", { name: "Alex Example, menu of alex@example.org" }),
    )
    // The languages are in a sub-menu of the person's menu.
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: /^(Language|Langue|Sprache|Lingua|Idioma|Język)/,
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
    const { router } = renderApp(`/studio/o/${onboarding?.organizationId}/p/${onboarding?.id}`)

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
    const { router } = renderApp(`/studio/o/${pricing?.organizationId}/p/${pricing?.id}`)

    expect(await screen.findByRole("dialog", { name: "Switch agent" })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      routerPathOf(agentUrlOf(world, "Helpful Assistant")),
    )
  })

  it("opens a project's only agent with no command center when the person has no other", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const [project] = world.projects
    renderApp(`/studio/o/${project?.organizationId}/p/${project?.id}`)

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
