import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { activateLocale, detectLocale } from "@/app/i18n"
import { rememberLastAgent } from "@/features/agents"
import {
  agentUrlOf,
  campaignOf,
  campaignsUrlOf,
  campaignUrlOf,
  evaluationsUrlOf,
  routerPathOf,
} from "@/test/eval-urls"
import { buildProjectAgent } from "@/test/factories/agents.factory"
import {
  buildCampaignManagerWorld,
  buildEvalWorld,
  buildEveryAccessWorld,
  buildManyAgentsWorld,
  buildNoAgentWorld,
  buildParticipantWorld,
  buildPendingInvitationsWorld,
  buildProjectAndCampaignAgentWorld,
  buildSeveralCampaignAgentsWorld,
  buildSeveralProjectsWorld,
  buildTenProjectsWorld,
  type EvalWorld,
  withNewsletterPilot,
} from "@/test/factories/eval-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { sidebarMenuEntries, sidebarMenuLink } from "@/test/sidebar-menus"

/** ⌘K on an Apple system, Ctrl+K elsewhere: the keys of both, whichever system runs the tests. */
const COMMAND_CENTER_SHORTCUT = "{Meta>}{Control>}k{/Control}{/Meta}"

/** A tab as a screen reader says it: its name, then how many agents it holds, in words. */
function spokenTextOf(tab: HTMLElement): string {
  const spoken = tab.cloneNode(true)
  if (!(spoken instanceof HTMLElement)) return ""
  for (const hidden of spoken.querySelectorAll("[aria-hidden='true']")) hidden.remove()
  return spoken.textContent
}

/** The id of an agent of the world, by its name. */
const agentIdOf = (world: EvalWorld, name: string) =>
  required(
    world.agents.find((agent) => agent.name === name),
    `the agent ${name}`,
  ).id

/** The tabs of the command center, in order, each with its number of agents. */
const tabsOf = (dialog: HTMLElement) => within(dialog).queryAllByRole("tab").map(spokenTextOf)

/** The headings of the sections of the command center's list, in order: `null` for one with none. */
const sectionsOf = (dialog: HTMLElement) =>
  // In the list alone: the choice of the organization is a group too.
  within(within(dialog).getByRole("listbox"))
    .getAllByRole("group")
    .map((group) => group.getAttribute("aria-labelledby"))
    .map((id) => (id ? (document.getElementById(id)?.textContent ?? null) : null))

/** The lines of the command center's list, in order. */
const optionsOf = (dialog: HTMLElement) =>
  within(dialog)
    .getAllByRole("option")
    .map((option) => option.textContent)

/** The line of the command center's list the keys are on. */
const highlightedOf = (dialog: HTMLElement) =>
  within(dialog).getByRole("option", { selected: true }).textContent

/** Shows the workspaces of another organization in the command center, from its menu. */
async function showOrganization(dialog: HTMLElement, from: string, to: string) {
  await userEvent.click(within(dialog).getByRole("button", { name: `Organization: ${from}` }))
  await userEvent.click(await screen.findByRole("menuitemradio", { name: to }))
  await within(dialog).findByRole("button", { name: `Organization: ${to}` })
}

/** The main world, whose one project holds more conversation agents, by their names. */
function buildOneProjectWorld(otherAgentNames: string[]) {
  const world = buildEvalWorld()
  const project = required(world.projects[0], "the project of the main world")
  world.agents.push(...otherAgentNames.map((name) => buildProjectAgent(project, { name })))
  return world
}

/** Opens the command center from the button at the top of the sidebar. */
async function openCommandCenter(agentName: string): Promise<HTMLElement> {
  await userEvent.click(
    await screen.findByRole("button", { name: `Switch agent, current agent: ${agentName}` }),
  )
  return screen.findByRole("dialog", { name: "Switch agent" })
}

describe("the app's home", () => {
  it("opens a participant's first active campaign, after a closed one first by name", async () => {
    const world = buildParticipantWorld()
    campaignOf(world, "Pricing questions").status = "closed"
    server.use(...worldHandlers(world))
    const { router } = renderApp("/eval/")

    expect(
      await screen.findByRole("heading", { name: "Support assistant pilot" }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      routerPathOf(`${campaignUrlOf(world, "Support assistant pilot")}/test`),
    )
  })

  it("opens the only agent, named in the sidebar, with no switcher and the person's menu", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp("/eval/")

    // The sidebar names the agent, and so does the title of its first page.
    expect(await screen.findByRole("heading", { name: "Helpful Assistant" })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf(agentUrlOf(world)))
    expect(screen.queryByRole("button", { name: /Switch agent/ })).not.toBeInTheDocument()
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
    rememberLastAgent(agentIdOf(world, "Helpful Assistant"))
    const { router } = renderApp("/eval/")

    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    expect(router.state.location.pathname).toBe(
      routerPathOf(evaluationsUrlOf(world, "Helpful Assistant")),
    )
    // A tab per project of the organization of the agent on screen, each with its number of
    // agents.
    expect(tabsOf(dialog)).toEqual(["Pricing 2 agents"])
    // One tab: the foot names its one digit.
    expect(within(dialog).getByText("1")).toBeInTheDocument()
    // The list opens on the project of the agent on screen, by type.
    expect(within(dialog).getByRole("tab", { name: /^Pricing/ })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    expect(sectionsOf(dialog)).toEqual(["Conversation agents", "Extraction agents"])
    expect(optionsOf(dialog)).toEqual(["Helpful AssistantCurrent", "Document Reader"])
    // The other organization is a choice away, with its projects, without the one that opens
    // the Desk only.
    await showOrganization(dialog, "Product", "Operations")

    expect(tabsOf(dialog)).toEqual(["Onboarding 1 agent"])
    expect(sectionsOf(dialog)).toEqual(["Conversation agents"])
    expect(optionsOf(dialog)).toEqual(["Writing Helper"])
    expect(within(dialog).queryByText("Support Assistant")).not.toBeInTheDocument()

    // Closing it keeps the agent, and a reload does not bring the dialog back.
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await waitFor(() => expect(router.state.location.search).toEqual({}))
    expect(router.state.location.pathname).toBe(
      routerPathOf(evaluationsUrlOf(world, "Helpful Assistant")),
    )
  })

  it("searches a project in the command center the home opens, and opens an agent with Enter", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp("/eval/")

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
        routerPathOf(evaluationsUrlOf(world, "Helpful Assistant")),
      ),
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("switches agent from the button at the top of the sidebar", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Writing Helper"))

    const dialog = await openCommandCenter("Writing Helper")
    // The list holds the agents of one project: another organization is a choice away.
    expect(within(dialog).queryByRole("option", { name: /Document Reader/ })).toBeNull()
    await showOrganization(dialog, "Operations", "Product")
    await userEvent.click(within(dialog).getByRole("option", { name: /Document Reader/ }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(evaluationsUrlOf(world, "Document Reader")),
      ),
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("opens on the tab of the agents opened last, the one on screen first, with several projects", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    rememberLastAgent(agentIdOf(world, "Document Reader"))
    rememberLastAgent(agentIdOf(world, "Writing Helper"))
    const { router } = renderApp(agentUrlOf(world, "Helpful Assistant"))

    const dialog = await openCommandCenter("Helpful Assistant")
    // The first tab, before the projects, and the one the list opens on.
    expect(tabsOf(dialog)).toEqual(["Recent", "Pricing 2 agents"])
    expect(within(dialog).getByRole("tab", { name: "Recent" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    // The agent on screen first, since it is the newest, and the project of each, whatever its
    // organization.
    expect(optionsOf(dialog)).toEqual([
      "Helpful AssistantPricing · ProductCurrent",
      "Writing HelperOnboarding · Operations",
      "Document ReaderPricing · Product",
    ])
    // A project's tab holds its agents alone, and a search looks in every project.
    await userEvent.click(within(dialog).getByRole("tab", { name: /^Pricing/ }))
    expect(optionsOf(dialog)).toEqual(["Helpful AssistantCurrent", "Document Reader"])
    const search = within(dialog).getByRole("combobox", { name: "Search an agent" })
    await userEvent.type(search, "writing")
    expect(optionsOf(dialog)).toEqual(["Writing Helper"])
    await userEvent.clear(search)
    await userEvent.click(within(dialog).getByRole("tab", { name: "Recent" }))
    await userEvent.click(within(dialog).getByRole("option", { name: /Writing Helper/ }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(evaluationsUrlOf(world, "Writing Helper")),
      ),
    )
  })

  it("searches from the tab of the agents opened last, the project of the agent on screen first", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    rememberLastAgent(agentIdOf(world, "Document Reader"))
    rememberLastAgent(agentIdOf(world, "Helpful Assistant"))
    renderApp(agentUrlOf(world, "Writing Helper"))

    const dialog = await openCommandCenter("Writing Helper")
    expect(within(dialog).getByRole("tab", { name: "Recent" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    // Every agent holds this letter, in its name or its project's.
    await userEvent.type(within(dialog).getByRole("combobox", { name: "Search an agent" }), "i")

    // Recent is no project: the project the command center opened on comes first.
    expect(sectionsOf(dialog)).toEqual([
      "Onboarding · Operations · Conversation agents",
      "Pricing · Product · Conversation agents",
      "Pricing · Product · Extraction agents",
    ])
    expect(optionsOf(dialog)).toEqual([
      "Writing HelperCurrent",
      "Helpful Assistant",
      "Document Reader",
    ])
  })

  it("shows no tab of recent agents while only the agent on screen was opened", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    const dialog = await openCommandCenter("Helpful Assistant")
    expect(within(dialog).queryByRole("tab", { name: "Recent" })).not.toBeInTheDocument()
    expect(within(dialog).getByRole("tab", { name: /^Pricing/ })).toHaveAttribute(
      "aria-selected",
      "true",
    )
  })

  it("searches every project from a tab, the shown one first, and a picked tab clears the search", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    const dialog = await openCommandCenter("Helpful Assistant")
    const search = within(dialog).getByRole("combobox", { name: "Search an agent" })
    // Every agent holds this letter, in its name or its project's.
    await userEvent.type(search, "i")

    // Each section names its project, and no tab is the shown one while the search mixes them.
    expect(sectionsOf(dialog)).toEqual([
      "Pricing · Product · Conversation agents",
      "Pricing · Product · Extraction agents",
      "Onboarding · Operations · Conversation agents",
    ])
    expect(optionsOf(dialog)).toEqual([
      "Helpful AssistantCurrent",
      "Document Reader",
      "Writing Helper",
    ])
    expect(within(dialog).queryByRole("tab", { selected: true })).not.toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole("tab", { name: /^Pricing/ }))

    expect(search).toHaveValue("")
    expect(sectionsOf(dialog)).toEqual(["Conversation agents", "Extraction agents"])
    expect(optionsOf(dialog)).toEqual(["Helpful AssistantCurrent", "Document Reader"])
  })

  it("keeps the arrows on the list after a click on a tab", async () => {
    const world = buildManyAgentsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Writing Helper"))

    const dialog = await openCommandCenter("Writing Helper")
    await userEvent.click(within(dialog).getByRole("tab", { name: /^Billing/ }))

    // The search takes the keys again, on the first line of the tab: the arrows move in the
    // list, and Enter opens the agent.
    expect(within(dialog).getByRole("combobox", { name: "Search an agent" })).toHaveFocus()
    await waitFor(() => expect(highlightedOf(dialog)).toBe("Billing Assistant"))
    await userEvent.keyboard("{ArrowDown}{Enter}")

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(evaluationsUrlOf(world, "Invoice Reader")),
      ),
    )
  })

  it("picks a tab with Enter without opening an agent, and closes with Escape from a tab", async () => {
    const world = buildManyAgentsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Writing Helper"))

    const dialog = await openCommandCenter("Writing Helper")
    const billing = within(dialog).getByRole("tab", { name: /^Billing/ })
    billing.focus()
    await userEvent.keyboard("{Enter}")

    // Enter is the tab's: the list shows its agents, and the agent on screen stays.
    expect(billing).toHaveAttribute("aria-selected", "true")
    expect(optionsOf(dialog)).toEqual(["Billing Assistant", "Invoice Reader"])
    expect(router.state.location.pathname).toBe(
      routerPathOf(evaluationsUrlOf(world, "Writing Helper")),
    )

    billing.focus()
    await userEvent.keyboard("{Escape}")

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("chooses the organization whose workspaces the tabs are, and keeps the keys in the search", async () => {
    const world = buildManyAgentsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Writing Helper"))

    const dialog = await openCommandCenter("Writing Helper")
    const search = within(dialog).getByRole("combobox", { name: "Search an agent" })
    // The organization of the agent on screen first, with its workspaces alone.
    expect(tabsOf(dialog)).toEqual(["Billing 2 agents", "Onboarding 4 agents"])

    await showOrganization(dialog, "Operations", "Support")

    // Its workspaces, the first one shown, and the search takes the keys again.
    expect(tabsOf(dialog)).toEqual(["Feedback 2 agents", "Help center 3 agents"])
    expect(within(dialog).getByRole("tab", { selected: true })).toHaveTextContent("Feedback")
    await waitFor(() => expect(search).toHaveFocus())
    // A search still looks in every organization, and names where each agent is.
    await userEvent.type(search, "quote")
    expect(optionsOf(dialog)).toEqual(["Quote Reader"])
    expect(sectionsOf(dialog)).toEqual(["Pricing · Product · Extraction agents"])
    await userEvent.clear(search)
    await userEvent.keyboard("{Enter}")

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(evaluationsUrlOf(world, "Summary Writer")),
      ),
    )
  })

  it("keeps the recent agents first and the campaigns last, whatever the organization shown", async () => {
    const world = withNewsletterPilot(buildSeveralProjectsWorld())
    server.use(...worldHandlers(world))
    rememberLastAgent(agentIdOf(world, "Writing Helper"))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    const dialog = await openCommandCenter("Helpful Assistant")
    expect(tabsOf(dialog)).toEqual(["Recent", "Pricing 2 agents", "Your campaigns 1 agent"])

    await showOrganization(dialog, "Product", "Operations")

    expect(tabsOf(dialog)).toEqual(["Recent", "Onboarding 1 agent", "Your campaigns 1 agent"])
    expect(within(dialog).getByRole("tab", { selected: true })).toHaveTextContent("Onboarding")
  })

  it("offers no choice of organization to a person of one organization", async () => {
    const world = buildTenProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    const dialog = await openCommandCenter("Helpful Assistant")
    // The ten projects, then the campaigns.
    expect(tabsOf(dialog)).toHaveLength(11)
    expect(within(dialog).queryByRole("button", { name: /^Organization/ })).toBeNull()
    // The digits stop at 9: the tabs past the ninth have none.
    expect(within(dialog).getByText("1–9")).toBeInTheDocument()
  })

  it("changes tab with Tab, Shift+Tab and the digits, which a search takes back", async () => {
    const world = buildManyAgentsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Writing Helper"))

    const dialog = await openCommandCenter("Writing Helper")
    const shown = () => spokenTextOf(within(dialog).getByRole("tab", { selected: true }))
    const search = within(dialog).getByRole("combobox", { name: "Search an agent" })
    expect(shown()).toBe("Onboarding 4 agents")
    // The foot names the keys of the tabs.
    expect(within(dialog).getByText("to change tab")).toBeInTheDocument()

    const organizationMenu = within(dialog).getByRole("button", {
      name: "Organization: Operations",
    })
    // To the right, around the end: the row starts with the choice of the organization, which
    // the keyboard reaches this way, then come the tabs.
    await userEvent.keyboard("{Tab}")
    expect(organizationMenu).toHaveFocus()
    expect(shown()).toBe("Onboarding 4 agents")
    await userEvent.keyboard("{Tab}")
    expect(shown()).toBe("Billing 2 agents")
    // The keys are on the first line of what the tab brings.
    await waitFor(() => expect(highlightedOf(dialog)).toBe("Billing Assistant"))
    await userEvent.keyboard("{Tab}")
    expect(shown()).toBe("Onboarding 4 agents")
    // To the left, and around the start.
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}{Shift>}{Tab}{/Shift}")
    expect(organizationMenu).toHaveFocus()
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    expect(shown()).toBe("Onboarding 4 agents")
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    expect(shown()).toBe("Billing 2 agents")
    // The search keeps the keys, so the arrows still move in the list.
    expect(search).toHaveFocus()
    // The foot names the digits of the tabs while they open one.
    expect(within(dialog).getByText("1–2")).toBeInTheDocument()

    await userEvent.keyboard("2")
    expect(shown()).toBe("Onboarding 4 agents")
    expect(search).toHaveValue("")
    // Past the last tab, a digit is a letter like another: it starts a search, and digits
    // are letters from then on.
    await userEvent.keyboard("9")
    expect(search).toHaveValue("9")
    await userEvent.keyboard("2")
    expect(search).toHaveValue("92")
    expect(within(dialog).queryByText("1–2")).toBeNull()
  })

  it("heads the list with the agents opened last for a person with one project and more than five agents", async () => {
    const world = buildOneProjectWorld([
      "Plan Advisor",
      "Feature Guide",
      "Welcome Assistant",
      "Checklist Guide",
      "Billing Assistant",
    ])
    server.use(...worldHandlers(world))
    rememberLastAgent(agentIdOf(world, "Feature Guide"))
    renderApp(agentUrlOf(world))

    const dialog = await openCommandCenter("Helpful Assistant")
    // One project: no tab, and a heading names the group, whose lines name no project.
    expect(tabsOf(dialog)).toEqual([])
    expect(sectionsOf(dialog)).toEqual(["Recent", "Conversation agents"])
    expect(optionsOf(dialog).slice(0, 3)).toEqual([
      "Helpful AssistantCurrent",
      "Feature Guide",
      "Helpful AssistantCurrent",
    ])
    expect(optionsOf(dialog)).toHaveLength(8)

    // A search lists each agent once.
    await userEvent.type(within(dialog).getByRole("combobox", { name: "Search an agent" }), "guide")
    expect(sectionsOf(dialog)).toEqual(["Conversation agents"])
    expect(optionsOf(dialog)).toEqual(["Feature Guide", "Checklist Guide"])
  })

  it("lists the agents alone for a person with one project and a handful of agents", async () => {
    const world = buildOneProjectWorld(["Plan Advisor", "Feature Guide"])
    server.use(...worldHandlers(world))
    rememberLastAgent(agentIdOf(world, "Feature Guide"))
    renderApp(agentUrlOf(world))

    // The agents opened last would only repeat a list this short.
    const dialog = await openCommandCenter("Helpful Assistant")
    expect(tabsOf(dialog)).toEqual([])
    // With no tab, the foot names the keys of the list alone, and Tab changes nothing.
    expect(within(dialog).getByText("to open")).toBeInTheDocument()
    expect(within(dialog).queryByText("to change tab")).not.toBeInTheDocument()
    expect(sectionsOf(dialog)).toEqual(["Conversation agents"])
    expect(optionsOf(dialog)).toEqual(["Helpful AssistantCurrent", "Plan Advisor", "Feature Guide"])
  })

  it("opens the command center with its shortcut, and says so when no agent matches", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Writing Helper"))
    expect(await screen.findByText("No dataset yet")).toBeInTheDocument()

    await userEvent.keyboard(COMMAND_CENTER_SHORTCUT)
    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    await userEvent.type(within(dialog).getByRole("combobox", { name: "Search an agent" }), "zzz")

    expect(await within(dialog).findByText("No agent matches this search.")).toBeInTheDocument()
    expect(within(dialog).queryByRole("option")).not.toBeInTheDocument()
  })

  it("opens the command center over the only project agent when a campaign brings another", async () => {
    const world = buildProjectAndCampaignAgentWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp("/eval/")

    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    expect(router.state.location.pathname).toBe(routerPathOf(agentUrlOf(world)))
    // One project and the agents of the campaigns: a tab each, the campaigns' last.
    expect(tabsOf(dialog)).toEqual(["Pricing 1 agent", "Your campaigns 1 agent"])
    expect(optionsOf(dialog)).toEqual(["Helpful AssistantCurrent"])
  })

  it("gives the agents of the person's campaigns a tab, which a search looks in from any tab", async () => {
    const world = buildProjectAndCampaignAgentWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    const dialog = await openCommandCenter("Helpful Assistant")
    // From the project's tab, by the name of the campaign: the section says where the agent is.
    const search = within(dialog).getByRole("combobox", { name: "Search an agent" })
    await userEvent.type(search, "pilot")
    expect(sectionsOf(dialog)).toEqual(["Your campaigns"])
    expect(optionsOf(dialog)).toEqual(["Writing Helper"])

    // The tab names its agents: their group has no heading.
    await userEvent.click(within(dialog).getByRole("tab", { name: /^Your campaigns/ }))
    expect(search).toHaveValue("")
    expect(sectionsOf(dialog)).toEqual([null])
    expect(optionsOf(dialog)).toEqual(["Writing Helper"])

    // It is a tab as the others for the keys: the first by its digit, the second by Tab.
    await userEvent.keyboard("1")
    expect(optionsOf(dialog)).toEqual(["Helpful AssistantCurrent"])
    await userEvent.keyboard("{Tab}")
    await waitFor(() => expect(highlightedOf(dialog)).toBe("Writing Helper"))

    // The agent opens its campaign, on the side the person takes part in.
    await userEvent.keyboard("{Enter}")
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(`${campaignUrlOf(world, "Writing pilot")}/test`),
      ),
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("opens on the tab of the campaigns when the agent on screen is one of theirs", async () => {
    const world = buildProjectAndCampaignAgentWorld()
    server.use(...worldHandlers(world))
    renderApp(`${campaignUrlOf(world, "Writing pilot")}/test`)

    const dialog = await openCommandCenter("Writing Helper")
    expect(within(dialog).getByRole("tab", { name: /^Your campaigns/ })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    expect(optionsOf(dialog)).toEqual(["Writing HelperCurrent"])

    // A search lists the shown tab first: the campaigns, then the projects, each named.
    await userEvent.type(within(dialog).getByRole("combobox", { name: "Search an agent" }), "e")
    expect(sectionsOf(dialog)).toEqual(["Your campaigns", "Pricing · Conversation agents"])
    expect(optionsOf(dialog)).toEqual(["Writing HelperCurrent", "Helpful Assistant"])
  })

  it("opens the command center over the first campaign of a person who tests on several agents", async () => {
    server.use(...worldHandlers(buildSeveralCampaignAgentsWorld()))
    renderApp("/eval/")

    const dialog = await screen.findByRole("dialog", { name: "Switch agent" })
    // The agents of the campaigns alone: one list under its heading, with no tab.
    expect(tabsOf(dialog)).toEqual([])
    expect(sectionsOf(dialog)).toEqual(["Your campaigns"])
    expect(within(dialog).getByRole("option", { name: /Writing Helper/ })).toBeInTheDocument()
  })

  it("gives no command center to a person with a single agent", async () => {
    server.use(...worldHandlers(buildEvalWorld()))
    renderApp("/eval/")
    expect(await screen.findByRole("heading", { name: "Helpful Assistant" })).toBeInTheDocument()

    await userEvent.keyboard(COMMAND_CENTER_SHORTCUT)

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Switch agent/ })).not.toBeInTheDocument()
  })

  it("says so when the person's projects have no agent", async () => {
    server.use(...worldHandlers(buildNoAgentWorld()))
    renderApp("/eval/")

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
    renderApp("/eval/")

    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it("offers its languages in the user menu, each in its own name", async () => {
    server.use(...worldHandlers(buildEvalWorld()))
    renderApp("/eval/")

    await userEvent.click(
      await screen.findByRole("button", { name: "Alex Example, menu of alex@example.org" }),
    )

    // The languages are in a sub-menu of the person's menu.
    await userEvent.click(await screen.findByRole("menuitem", { name: /^Language/ }))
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
    renderApp("/eval/")

    await userEvent.click(
      await screen.findByRole("button", { name: "Alex Example, menu of alex@example.org" }),
    )
    // The languages are in a sub-menu of the person's menu.
    await userEvent.click(await screen.findByRole("menuitem", { name: /^Language/ }))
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

describe("the sections of an agent", () => {
  /** The entries of the sidebar's first level: the agent's sections and menus. */
  const sectionLinks = () =>
    [
      ...screen
        .getByRole("navigation", { name: "Sections of Helpful Assistant" })
        .querySelectorAll('[data-sidebar="menu-button"]'),
    ].map((entry) => entry.textContent)

  it("makes the first page a hub for a person who holds several, and opens one from a card", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    const main = within(await screen.findByRole("main"))
    expect(await main.findByRole("link", { name: /^Evaluations/ })).toBeInTheDocument()
    expect(sectionLinks()).toEqual(["Overview", "Evaluations", "Campaigns"])

    await userEvent.click(main.getByRole("link", { name: /^Campaigns/ }))

    expect(await screen.findByRole("heading", { name: "Campaigns" })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf(campaignsUrlOf(world)))
  })

  it("opens on the review campaigns of an agent that opens nothing else", async () => {
    const world = buildCampaignManagerWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp("/eval/")

    expect(await screen.findByRole("heading", { name: "Campaigns" })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf(campaignsUrlOf(world)))
    expect(sectionLinks()).toEqual(["Campaigns"])
  })

  it("folds Campaigns on a page of Evaluations, and Evaluations on a page of Campaigns", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(evaluationsUrlOf(world))

    const evaluations = await screen.findByRole("button", { name: "Evaluations" })
    expect(evaluations).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByRole("button", { name: "Campaigns" })).not.toHaveAttribute(
      "aria-expanded",
      "true",
    )

    await userEvent.click(screen.getByRole("button", { name: "Campaigns" }))
    await userEvent.click(await screen.findByRole("link", { name: "List all" }))
    expect(await screen.findByRole("heading", { name: "Campaigns" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Campaigns" })).toHaveAttribute(
      "aria-expanded",
      "true",
    )
    expect(screen.getByRole("button", { name: "Evaluations" })).not.toHaveAttribute(
      "aria-expanded",
      "true",
    )
  })

  it("opens the dialog of a new dataset from the sidebar, and closes it with its URL", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(evaluationsUrlOf(world))

    await userEvent.click(await screen.findByRole("link", { name: "New dataset" }))
    const dialog = await screen.findByRole("dialog", { name: "New dataset" })
    expect(router.state.location.search).toEqual({ create: true })

    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(router.state.location.search).toEqual({})
  })

  it("opens on the evaluations of an agent that opens nothing else", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    expect(await screen.findByText("No dataset yet")).toBeInTheDocument()
    expect(sectionLinks()).toEqual(["Evaluations"])
  })

  it("finds no evaluations for a person who does not evaluate the agent", async () => {
    const world = buildCampaignManagerWorld()
    server.use(...worldHandlers(world))
    renderApp(evaluationsUrlOf(world))

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })

  it("lists the agent's campaigns in the Campaigns menu, grouped by where they stand", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(await screen.findByRole("link", { name: "Onboarding answers" })).toBeInTheDocument()
    expect(sidebarMenuEntries("Campaigns")).toEqual([
      "List all",
      "New campaign",
      "Active",
      "Support assistant pilot",
      "Draft",
      "Onboarding answers",
      "Closed",
      "Spring review",
    ])

    // A menu folds away, and opens again.
    await userEvent.click(screen.getByRole("button", { name: "Campaigns" }))
    expect(screen.queryByRole("link", { name: "Onboarding answers" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Campaigns" }))
    expect(screen.getByRole("link", { name: "Onboarding answers" })).toBeInTheDocument()
  })

  it("lists the campaigns a person reviews or tests on the agent in Campaigns, a sub-menu per role", async () => {
    const world = buildEveryAccessWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(await screen.findByRole("button", { name: "Tester" })).toBeInTheDocument()
    expect(sectionLinks()).toEqual(["Overview", "Evaluations", "Campaigns"])
    expect(sidebarMenuEntries("Tester")).toEqual(["Active", "Support assistant pilot"])
    expect(sidebarMenuEntries("Reviewer")).toEqual(["Closed", "Spring review"])
    expect(sidebarMenuLink("Tester", "Support assistant pilot")).toHaveAttribute(
      "href",
      `${campaignUrlOf(world, "Support assistant pilot")}/test`,
    )
  })

  it("leaves out the campaigns a person takes part in on another agent", async () => {
    const world = buildEveryAccessWorld()
    for (const campaign of world.campaigns) campaign.agentId = crypto.randomUUID()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(await screen.findByRole("button", { name: "Campaigns" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Tester" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Reviewer" })).not.toBeInTheDocument()
  })
})

describe("the URLs of a project and an agent", () => {
  it("opens a project's agent from the project's URL", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const onboarding = world.projects.find((project) => project.name === "Onboarding")
    const { router } = renderApp(`/eval/o/${onboarding?.organizationId}/p/${onboarding?.id}`)

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(evaluationsUrlOf(world, "Writing Helper")),
      ),
    )
  })

  it("opens the command center over a project's agent, where the Studio's app menu leads", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const pricing = world.projects.find((project) => project.name === "Pricing")
    const { router } = renderApp(`/eval/o/${pricing?.organizationId}/p/${pricing?.id}`)

    expect(await screen.findByRole("dialog", { name: "Switch agent" })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      routerPathOf(evaluationsUrlOf(world, "Helpful Assistant")),
    )
  })

  it("opens a project's only agent with no command center when the person has no other", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    const [project] = world.projects
    renderApp(`/eval/o/${project?.organizationId}/p/${project?.id}`)

    expect(await screen.findByRole("heading", { name: "Helpful Assistant" })).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("finds no agent of a project that does not grant evaluation", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Support Assistant"))

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })
})

describe("the invitations", () => {
  it("open from the envelope of the sidebar, and an accepted campaign joins the person's", async () => {
    const world = buildPendingInvitationsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "2 pending invitations" }))
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText(/Review campaign · Pricing · Product/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Workspace · Onboarding · Operations/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Tester" })).not.toBeInTheDocument()

    await userEvent.click(
      within(dialog).getByRole("button", {
        name: "Accept the invitation to Support assistant pilot",
      }),
    )

    expect(await screen.findByText("You joined Support assistant pilot.")).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Tester" })).toBeInTheDocument()
    expect(sidebarMenuEntries("Tester")).toEqual(["Active", "Support assistant pilot"])
    expect(await screen.findByRole("button", { name: "1 pending invitation" })).toBeInTheDocument()
  })

  it("can be declined, and the envelope goes with the last one", async () => {
    const world = buildPendingInvitationsWorld()
    world.myInvitations = world.myInvitations.filter(
      (entry) => entry.invitation.targetType === "project",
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
