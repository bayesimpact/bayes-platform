import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { rememberLastAgent } from "@/features/agents"
import { agentOf, agentUrlOf, routerPathOf } from "@/test/desk-urls"
import { buildProjectAgent } from "@/test/factories/agents.factory"
import {
  buildSeveralAgentsWorld,
  buildSeveralProjectsWorld,
  buildTenProjectsWorld,
} from "@/test/factories/desk-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"

/** Opens the command center from the button at the top of the sidebar. */
async function openCommandCenter(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: /Switch agent/ }))
  return screen.findByRole("dialog", { name: "Switch agent" })
}

/** Shows the workspaces of another organization in the command center, from its menu. */
async function showOrganization(dialog: HTMLElement, from: string, to: string) {
  await userEvent.click(within(dialog).getByRole("button", { name: `Organization: ${from}` }))
  await userEvent.click(await screen.findByRole("menuitemradio", { name: to }))
  await within(dialog).findByRole("button", { name: `Organization: ${to}` })
}

/** The texts of the tabs, in order: a project's ends with its number of agents. */
const tabsOf = (dialog: HTMLElement) =>
  within(dialog)
    .queryAllByRole("tab")
    .map((tab) => tab.textContent)

/** The text of the tab whose agents the list holds. */
const shownTabOf = (dialog: HTMLElement) =>
  within(dialog).getByRole("tab", { selected: true }).textContent

/** The texts of the lines of the list, in order. */
const optionsOf = (dialog: HTMLElement) =>
  within(dialog)
    .queryAllByRole("option")
    .map((option) => option.textContent)

/**
 * The headings of the sections of the list, in order: `null` for a section with none. The list
 * alone: the choice of the organization is a group too.
 */
const sectionsOf = (dialog: HTMLElement) =>
  within(within(dialog).getByRole("listbox"))
    .getAllByRole("group")
    .map((group) => group.getAttribute("aria-labelledby"))
    .map((id) => (id ? document.getElementById(id)?.textContent : null))

const searchOf = (dialog: HTMLElement) =>
  within(dialog).getByRole("combobox", { name: "Search an agent" })

describe("the tabs of the command center", () => {
  it("open on the agents opened last, the one on screen first, each with its project", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    rememberLastAgent(agentOf(world, "Help Center Guide").id)
    rememberLastAgent(agentOf(world, "Pricing Assistant").id)
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    const dialog = await openCommandCenter()

    // The first tab, before the projects of the organization of the agent on screen, and the
    // one the list opens on.
    expect(tabsOf(dialog)).toEqual(["Recent", "Pricing1", "Support2"])
    expect(shownTabOf(dialog)).toBe("Recent")
    // The agent on screen first, since it is the newest; the recent agents span every
    // organization, and each names its own.
    expect(optionsOf(dialog)).toEqual([
      "Helpful AssistantSupport · ProductCurrent",
      "Pricing AssistantPricing · Product",
      "Help Center GuideHelp center · Operations",
    ])

    // A project's tab holds its agents alone, and the tab of the recent ones brings them back.
    await userEvent.click(within(dialog).getByRole("tab", { name: /^Pricing/ }))
    expect(optionsOf(dialog)).toEqual(["Pricing Assistant"])
    await userEvent.click(within(dialog).getByRole("tab", { name: "Recent" }))
    await userEvent.click(within(dialog).getByRole("option", { name: /Help Center Guide/ }))

    expect(
      await screen.findByRole("button", { name: "Switch agent, current agent: Help Center Guide" }),
    ).toBeInTheDocument()
    expect(screen.queryByRole("dialog", { name: "Switch agent" })).not.toBeInTheDocument()
  })

  it("show no tab of recent agents while only the agent on screen was opened", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    const dialog = await openCommandCenter()

    expect(tabsOf(dialog)).toEqual(["Pricing1", "Support2"])
    expect(shownTabOf(dialog)).toBe("Support2")
    expect(optionsOf(dialog)).toEqual(["Helpful AssistantCurrent", "Document Reader"])
  })

  it("let a search look in every project, the shown one first, and clear it when one is picked", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))
    const dialog = await openCommandCenter()
    const search = searchOf(dialog)

    // "product" is the organization of two projects: the one whose tab shows comes first.
    await userEvent.type(search, "product")

    expect(sectionsOf(dialog)).toEqual([
      "Support · Product · Conversation agents",
      "Support · Product · Extraction agents",
      "Pricing · Product · Conversation agents",
    ])
    expect(optionsOf(dialog)).toEqual([
      "Helpful AssistantCurrent",
      "Document Reader",
      "Pricing Assistant",
    ])
    // A search shows no tab as the one the list holds.
    expect(within(dialog).queryByRole("tab", { selected: true })).not.toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole("tab", { name: /^Pricing/ }))

    expect(search).toHaveValue("")
    expect(sectionsOf(dialog)).toEqual(["Conversation agents"])
    expect(optionsOf(dialog)).toEqual(["Pricing Assistant"])
  })

  it("give the keys back to the search after a click, on the first line of the tab", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Pricing Assistant"))
    const dialog = await openCommandCenter()

    await userEvent.click(within(dialog).getByRole("tab", { name: /^Support/ }))

    // The search takes the keys again, on the first line of the tab: the arrows move in the
    // list, and Enter opens the agent.
    expect(searchOf(dialog)).toHaveFocus()
    await waitFor(() =>
      expect(within(dialog).getByRole("option", { selected: true })).toHaveTextContent(
        "Helpful Assistant",
      ),
    )
    await userEvent.keyboard("{ArrowDown}{Enter}")

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `${routerPathOf(agentUrlOf(world, "Document Reader"))}/extraction`,
      ),
    )
  })

  it("change with Tab, Shift+Tab and the digits, which a search takes back", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))
    const dialog = await openCommandCenter()
    const search = searchOf(dialog)
    expect(shownTabOf(dialog)).toBe("Support2")

    const organizationMenu = within(dialog).getByRole("button", { name: "Organization: Product" })
    // To the right, around the end: the row starts with the choice of the organization, which
    // the keyboard reaches this way, then come the tabs.
    await userEvent.keyboard("{Tab}")
    expect(organizationMenu).toHaveFocus()
    expect(shownTabOf(dialog)).toBe("Support2")
    await userEvent.keyboard("{Tab}")
    expect(shownTabOf(dialog)).toBe("Pricing1")
    await userEvent.keyboard("{Tab}")
    expect(shownTabOf(dialog)).toBe("Support2")
    // To the left, and around the start.
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}{Shift>}{Tab}{/Shift}")
    expect(organizationMenu).toHaveFocus()
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    expect(shownTabOf(dialog)).toBe("Support2")
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    expect(shownTabOf(dialog)).toBe("Pricing1")
    // The foot names the digits while they open a tab.
    expect(within(dialog).getByText("1–9")).toBeInTheDocument()
    // The search keeps the keys, so the arrows still move in the list, from its first line.
    expect(search).toHaveFocus()
    await waitFor(() =>
      expect(within(dialog).getByRole("option", { selected: true })).toHaveTextContent(
        "Pricing Assistant",
      ),
    )

    await userEvent.keyboard("2")
    expect(shownTabOf(dialog)).toBe("Support2")
    expect(search).toHaveValue("")
    // Past the last tab, a digit is a letter like another: it starts a search, and digits
    // are letters from then on.
    await userEvent.keyboard("9")
    expect(search).toHaveValue("9")
    await userEvent.keyboard("2")
    expect(search).toHaveValue("92")
    expect(within(dialog).queryByText("1–9")).toBeNull()
  })

  it("keep Enter for the tab that has the focus, and let Escape close the dialog", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Pricing Assistant"))
    const dialog = await openCommandCenter()
    const supportTab = within(dialog).getByRole("tab", { name: /^Support/ })

    // Enter picks the tab: the list around it does not take the key to open its own line.
    act(() => supportTab.focus())
    await userEvent.keyboard("{Enter}")

    expect(supportTab).toHaveAttribute("aria-selected", "true")
    expect(optionsOf(dialog)).toEqual(["Helpful Assistant", "Document Reader"])
    expect(router.state.location.pathname).toBe(
      routerPathOf(agentUrlOf(world, "Pricing Assistant")),
    )

    act(() => supportTab.focus())
    await userEvent.keyboard("{Escape}")

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Switch agent" })).not.toBeInTheDocument(),
    )
  })
})

describe("the organizations of the command center", () => {
  it("are a choice at the start of the tabs, which keeps the keys in the search", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world, "Helpful Assistant"))
    const dialog = await openCommandCenter()
    const search = searchOf(dialog)
    // The organization of the agent on screen first, with its workspaces alone.
    expect(tabsOf(dialog)).toEqual(["Pricing1", "Support2"])

    await showOrganization(dialog, "Product", "Operations")

    // Its workspaces, the first one shown, and the search takes the keys again.
    expect(tabsOf(dialog)).toEqual(["Help center1"])
    expect(shownTabOf(dialog)).toBe("Help center1")
    expect(optionsOf(dialog)).toEqual(["Help Center Guide"])
    await waitFor(() => expect(search).toHaveFocus())
    // A search still looks in every organization, and names where each agent is.
    await userEvent.type(search, "reader")
    expect(optionsOf(dialog)).toEqual(["Document Reader"])
    expect(sectionsOf(dialog)).toEqual(["Support · Product · Extraction agents"])
    await userEvent.clear(search)
    await userEvent.keyboard("{Enter}")

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        routerPathOf(agentUrlOf(world, "Help Center Guide")),
      ),
    )
  })

  it("clear the search when one is chosen", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))
    const dialog = await openCommandCenter()
    const search = searchOf(dialog)
    await userEvent.type(search, "reader")

    await showOrganization(dialog, "Product", "Operations")

    expect(search).toHaveValue("")
    expect(optionsOf(dialog)).toEqual(["Help Center Guide"])
  })

  it("are no choice for a person of one organization", async () => {
    const world = buildTenProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    const dialog = await openCommandCenter()

    expect(within(dialog).getAllByRole("tab")).toHaveLength(10)
    expect(within(dialog).queryByRole("button", { name: /^Organization/ })).not.toBeInTheDocument()
  })
})

describe("the foot of the command center", () => {
  it("names the keys of the tabs when there are tabs", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    const dialog = await openCommandCenter()

    expect(within(dialog).getByText("to move")).toBeInTheDocument()
    expect(within(dialog).getByText("to open")).toBeInTheDocument()
    const tabKeys = within(dialog).getByText("to change tab").parentElement
    expect(tabKeys).toHaveTextContent("Tab1–9to change tab")
  })

  it("names the keys of the list alone for a person with one project", async () => {
    const world = buildSeveralAgentsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    const dialog = await openCommandCenter()

    expect(within(dialog).getByText("to move")).toBeInTheDocument()
    expect(within(dialog).getByText("to open")).toBeInTheDocument()
    expect(within(dialog).queryByText("to change tab")).not.toBeInTheDocument()
  })
})

describe("the command center of a person with one project", () => {
  /** The three agents of one project, and three more: more than the device remembers. */
  function buildSixAgentsWorld() {
    const world = buildSeveralAgentsWorld()
    const [project] = world.projects
    if (!project) throw new Error("The world has no project")
    world.agents.push(
      ...["Plan Advisor", "Feature Guide", "Welcome Assistant"].map((name) =>
        buildProjectAgent(project, { name }),
      ),
    )
    return world
  }

  it("heads the list with the agents opened last, with no tab, once it has more than five agents", async () => {
    const world = buildSixAgentsWorld()
    server.use(...worldHandlers(world))
    rememberLastAgent(agentOf(world, "Writing Helper").id)
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    const dialog = await openCommandCenter()

    expect(tabsOf(dialog)).toEqual([])
    expect(sectionsOf(dialog)).toEqual(["Recent", "Conversation agents", "Extraction agents"])
    // The recent ones name no project, since there is one, then every agent by type.
    expect(optionsOf(dialog)).toEqual([
      "Helpful AssistantCurrent",
      "Writing Helper",
      "Helpful AssistantCurrent",
      "Writing Helper",
      "Plan Advisor",
      "Feature Guide",
      "Welcome Assistant",
      "Document Reader",
    ])

    // A search lists each agent once.
    await userEvent.type(searchOf(dialog), "writing")
    expect(sectionsOf(dialog)).toEqual(["Conversation agents"])
    expect(optionsOf(dialog)).toEqual(["Writing Helper"])
  })

  it("lists no recent agent while it has five agents or fewer, which the list already shows", async () => {
    const world = buildSeveralAgentsWorld()
    server.use(...worldHandlers(world))
    rememberLastAgent(agentOf(world, "Writing Helper").id)
    renderApp(agentUrlOf(world, "Helpful Assistant"))

    const dialog = await openCommandCenter()

    expect(sectionsOf(dialog)).toEqual(["Conversation agents", "Extraction agents"])
    expect(optionsOf(dialog)).toEqual([
      "Helpful AssistantCurrent",
      "Writing Helper",
      "Document Reader",
    ])
  })

  it("keeps Tab and the digits for the browser and the search, with no tab to change", async () => {
    const world = buildSeveralAgentsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))
    const dialog = await openCommandCenter()

    await userEvent.keyboard("1")

    expect(searchOf(dialog)).toHaveValue("1")
  })
})
