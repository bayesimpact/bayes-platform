import { closeSidePanel } from "@bayes-platform/app-ui/testing/side-panel"
import {
  StudioAgentSettingsRoutes,
  StudioAgentsRoutes,
  StudioConversationsRoutes,
} from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { delay } from "msw"
import { afterEach, describe, expect, it, vi } from "vitest"
import { buildMemory } from "@/test/factories/memories.factory"
import {
  buildAgentSettingsWorld,
  buildPromptVariablesWorld,
  buildSeveralProjectsWorld,
  buildStudioWorld,
  type StudioWorld,
} from "@/test/factories/studio-world.factory"
import { writeMessage } from "@/test/message-box"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf, routerPathOf, sessionUrlOf } from "@/test/studio-urls"

/** Opens the settings panel from the button of the page, and returns it. */
async function openSettings() {
  await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
  return screen.findByRole("complementary", { name: "Settings" })
}

/** The tab of the side panel with this name, in the panel's row. */
const sidePanelTab = (name: string) => screen.getByRole("tab", { name })

/** The button beside a tab of the side panel's row, which closes that tab alone. */
const closeButtonOfTab = (name: string) =>
  within(required(sidePanelTab(name).parentElement, "the tab's place in the row")).getByRole(
    "button",
    // Named after its tab, so each close button of the row says which tab it closes.
    { name: `Close the tab ${name}` },
  )

/**
 * Opens a tab from the « + » menu of the side panel's row, which takes the place of the page's
 * buttons while the panel shows.
 */
async function openFromPanelMenu(name: RegExp) {
  await userEvent.click(screen.getByRole("button", { name: "Open in the panel" }))
  await userEvent.click(await screen.findByRole("menuitem", { name }))
}

/** The pause of the autosave, then its request: longer than a query's usual wait. */
const AFTER_AUTOSAVE = { timeout: 3000 }

describe("the settings of an agent, beside its playground", () => {
  it("open from a new conversation, on the draft's settings", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const panel = await openSettings()

    expect(await within(panel).findByRole("textbox", { name: "Instructions" })).toHaveValue(
      "You are a helpful assistant. Answer the customer's questions about the product.",
    )
    expect(within(panel).getByRole("textbox", { name: "Greeting" })).toHaveValue(
      "Hello! Ask me anything about our plans.",
    )
    expect(within(panel).getByRole("status")).toHaveTextContent("Draft saved")
  })

  it("open with the side panel's shortcut when it holds nothing, and close with it, from a field too", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    await screen.findByRole("button", { name: "Show the side panel" })

    // ⌘J on an Apple system, Ctrl+J elsewhere: the keys of both, whichever system runs the tests.
    await userEvent.keyboard("{Meta>}{Control>}j{/Control}{/Meta}")
    const panel = await screen.findByRole("complementary", { name: "Settings" })

    await userEvent.click(await within(panel).findByRole("textbox", { name: "Instructions" }))
    await userEvent.keyboard("{Meta>}{Control>}j{/Control}{/Meta}")
    await waitFor(() =>
      expect(screen.queryByRole("complementary", { name: "Settings" })).not.toBeInTheDocument(),
    )
  })

  it("save a change to the draft after a pause, with the changed setting alone", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Instructions" }),
      " Answer in one sentence.",
    )

    expect(within(panel).getByRole("status")).toHaveTextContent("Saving…")
    await waitFor(
      () =>
        expect(world.settingsUpdates).toEqual([
          {
            instructions:
              "You are a helpful assistant. Answer the customer's questions about the product. Answer in one sentence.",
          },
        ]),
      AFTER_AUTOSAVE,
    )
    await waitFor(() => expect(within(panel).getByRole("status")).toHaveTextContent("Draft saved"))
  })

  it("show the greeting the person just changed on the new conversation", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    const greeting = await within(panel).findByRole("textbox", { name: "Greeting" })
    await userEvent.clear(greeting)
    await userEvent.type(greeting, "Welcome! What do you need?")

    await waitFor(
      () => expect(screen.getAllByText("Welcome! What do you need?").length).toBeGreaterThan(1),
      AFTER_AUTOSAVE,
    )
    expect(world.settingsUpdates.at(-1)).toEqual({ greetingMessage: "Welcome! What do you need?" })
  })

  it("start a draft for an agent that has none, which the playground then runs", async () => {
    const world = buildStudioWorld()
    const [agent] = world.agents
    world.agentVersions[agent?.id ?? ""] = (world.agentVersions[agent?.id ?? ""] ?? []).filter(
      (version) => !version.isDraft,
    )
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    expect(
      await screen.findByRole("button", {
        name: "Settings version new messages run with: v2 · in production",
      }),
    ).toBeInTheDocument()
    const panel = await openSettings()
    // Nothing differs from the saved version yet: the foot of the panel names it.
    expect(await within(panel).findByRole("status")).toHaveTextContent("v2 · in production")

    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Instructions" }),
      " Be brief.",
    )

    expect(
      await screen.findByRole(
        "button",
        { name: "Settings version new messages run with: v3 · Draft" },
        AFTER_AUTOSAVE,
      ),
    ).toBeInTheDocument()
  })

  it("start a draft the agent then holds, which its copy may start from", async () => {
    const world = buildStudioWorld()
    const agent = required(world.agents[0], "the agent")
    agent.draftRevision = undefined
    world.agentVersions[agent.id] = (world.agentVersions[agent.id] ?? []).filter(
      (version) => !version.isDraft,
    )
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Instructions" }),
      " Be brief.",
    )
    await waitFor(
      () => expect(within(panel).getByRole("status")).toHaveTextContent("Draft saved"),
      AFTER_AUTOSAVE,
    )
    await userEvent.click(screen.getByRole("button", { name: "More" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Duplicate" }))

    // The person's agents, read again, hold the draft just created.
    const dialog = await screen.findByRole("dialog", { name: "Duplicate Agent" })
    expect(within(dialog).getByRole("radio", { name: /^Draft \(version 3\)/ })).toBeChecked()
  })

  it("edit the tools of a conversation agent in a tab of their own", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    await userEvent.click(await within(panel).findByRole("tab", { name: "Tools" }))
    await userEvent.click(within(panel).getByRole("button", { name: "Memory: Off" }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Ask before saving" }))
    await userEvent.click(
      within(panel).getByRole("switch", { name: "Suggest follow-up questions" }),
    )

    expect(
      await within(panel).findByRole("button", { name: "Maximum per answer: 2" }),
    ).toBeInTheDocument()
    await waitFor(
      () =>
        expect(world.settingsUpdates).toEqual([
          { memoryMode: "ask", followUpSuggestionsEnabled: true },
        ]),
      AFTER_AUTOSAVE,
    )
  })

  it("refuse a value the rules refuse, and say that it is not saved", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()
    await userEvent.click(await within(panel).findByRole("tab", { name: "Model" }))

    // The model takes a temperature from 0 to 2.
    const temperature = await within(panel).findByRole("spinbutton", { name: "Temperature" })
    await userEvent.clear(temperature)
    await userEvent.type(temperature, "9")

    expect(
      await within(panel).findByText("Temperature must be between 0.0 and 2.0"),
    ).toBeInTheDocument()
    expect(within(panel).getByRole("status")).toHaveTextContent("Unsaved changes")
    // Nothing reached the API: there is no save to try again.
    expect(within(panel).queryByRole("button", { name: "Retry" })).not.toBeInTheDocument()
  })

  it("say that the API refused a change, and try again on a new change", async () => {
    const world = buildStudioWorld()
    server.use(
      mockRoute(StudioAgentSettingsRoutes.updateDraft, () => apiError(500), { once: true }),
      ...worldHandlers(world),
    )
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    const instructions = await within(panel).findByRole("textbox", { name: "Instructions" })
    await userEvent.type(instructions, " One.")
    await waitFor(
      () => expect(within(panel).getByRole("status")).toHaveTextContent("Unsaved changes"),
      AFTER_AUTOSAVE,
    )
    // A toast says so, with no word of the API's own: the foot keeps the changes unsaved.
    expect(
      await screen.findByText("These changes could not be saved. Try again."),
    ).toBeInTheDocument()
    expect(within(panel).queryByRole("alert")).not.toBeInTheDocument()
    await userEvent.type(instructions, " Two.")

    await waitFor(
      () => expect(within(panel).getByRole("status")).toHaveTextContent("Draft saved"),
      AFTER_AUTOSAVE,
    )
    expect(world.settingsUpdates).toHaveLength(1)
  })

  it("try a refused save again when the person asks", async () => {
    const world = buildStudioWorld()
    server.use(
      mockRoute(
        StudioAgentSettingsRoutes.updateDraft,
        () => apiError(400, "Invalid instructions"),
        { once: true },
      ),
      ...worldHandlers(world),
    )
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Instructions" }),
      " One.",
    )
    expect(await screen.findByText("Invalid instructions", {}, AFTER_AUTOSAVE)).toBeInTheDocument()
    expect(within(panel).queryByRole("alert")).not.toBeInTheDocument()
    await userEvent.click(
      await within(panel).findByRole("button", { name: "Retry" }, AFTER_AUTOSAVE),
    )

    await waitFor(
      () => expect(within(panel).getByRole("status")).toHaveTextContent("Draft saved"),
      AFTER_AUTOSAVE,
    )
    expect(world.settingsUpdates).toHaveLength(1)
  })

  it("edit the default of each variable the instructions declare", async () => {
    const world = buildPromptVariablesWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    const plan = await within(panel).findByRole("textbox", { name: "{{ plan }}" })
    expect(plan).toHaveValue("Pro")
    await userEvent.type(within(panel).getByRole("textbox", { name: "{{ customer_name }}" }), "Ada")

    await waitFor(
      () =>
        expect(world.settingsUpdates).toEqual([
          { variables: { customer_name: "Ada", plan: "Pro" } },
        ]),
      AFTER_AUTOSAVE,
    )
  })

  it("stay open when the first message opens the conversation, and close from their tab", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    await openSettings()

    await writeMessage(
      await screen.findByRole("textbox", { name: /^Message to/ }),
      "Can we pay monthly?",
      { send: true },
    )

    expect(await screen.findByText(/Here is what I found about/)).toBeInTheDocument()
    expect(screen.getByRole("complementary", { name: "Settings" })).toBeInTheDocument()
    await userEvent.click(closeButtonOfTab("Settings"))
    await waitFor(() =>
      expect(screen.queryByRole("complementary", { name: "Settings" })).not.toBeInTheDocument(),
    )
  })

  it("open beside a conversation too", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, "Refund after a downgrade"))
    await screen.findByText(/It depends on your plan/)

    const panel = await openSettings()

    expect(await within(panel).findByRole("textbox", { name: "Instructions" })).toBeInTheDocument()
  })

  it("only show to a person who may not change the agent, every field off", async () => {
    const world = buildStudioWorld()
    for (const agent of world.agents) agent.permissions = []
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const panel = await openSettings()

    expect(await within(panel).findByRole("textbox", { name: "Instructions" })).toBeDisabled()
    expect(
      within(panel).getByText("Only the managers of this agent can change its settings."),
    ).toBeInTheDocument()
    expect(within(panel).queryByRole("status")).not.toBeInTheDocument()
  })

  it("say so when the agent has no settings yet", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Writing Helper"))

    const panel = await openSettings()

    // The world holds no version of this agent's settings.
    expect(await within(panel).findByText("This agent has no settings yet.")).toBeInTheDocument()
  })

  it("say so when the settings cannot load, and load them again on a retry", async () => {
    const world = buildStudioWorld()
    let isApiDown = true
    server.use(
      mockRoute(StudioAgentsRoutes.getVersions, ({ params }) =>
        isApiDown ? apiError(500) : (world.agentVersions[params.agentId] ?? []),
      ),
      ...worldHandlers(world),
    )
    renderApp(agentUrlOf(world))

    const panel = await openSettings()

    expect(
      await within(panel).findByText("The settings of this agent could not load."),
    ).toBeInTheDocument()
    isApiDown = false
    await userEvent.click(within(panel).getByRole("button", { name: "Try again" }))
    // The settings take the place of the failure, in a panel drawn again.
    expect(await screen.findByRole("textbox", { name: "Instructions" })).toBeInTheDocument()
  })
})

/** A window of that width, which the media queries read too, as happy-dom gives 1024 pixels. */
function setWindowWidth(width: number) {
  vi.spyOn(window, "innerWidth", "get").mockReturnValue(width)
  const matchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, "matchMedia").mockImplementation((query) => {
    const minWidth = /^\(min-width: (\d+)rem\)$/.exec(query)?.[1]
    if (minWidth === undefined) return matchMedia(query)
    // Safe: the app reads only `matches` and the change listeners of the list.
    return {
      matches: width >= Number(minWidth) * 16,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList
  })
}

/**
 * The settings panel the page opened by itself, once its form shows: the panel of its skeleton
 * gives way to the form's, and the page and the panel load together, which takes longer than a
 * query's usual wait.
 */
async function settingsOpenedByItself() {
  await screen.findByRole("textbox", { name: "Instructions" }, { timeout: 3000 })
  return screen.getByRole("complementary", { name: "Settings" })
}

describe("the settings of an agent, on a wide window", () => {
  afterEach(() => vi.restoreAllMocks())

  it("open by themselves beside the playground, at half its room, leaving the focus", async () => {
    setWindowWidth(1600)
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const panel = await settingsOpenedByItself()
    expect(within(panel).getByRole("separator", { name: "Resize the panel" })).toHaveAttribute(
      "aria-valuenow",
      "800",
    )
    expect(panel.contains(document.activeElement)).toBe(false)
  })

  it("keep the width the person gave them on the next pages of the agent", async () => {
    setWindowWidth(1600)
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))
    const panel = await settingsOpenedByItself()
    within(panel).getByRole("separator", { name: "Resize the panel" }).focus()
    await userEvent.keyboard("{ArrowLeft}")

    await router.navigate({ to: routerPathOf(sessionUrlOf(world, "Refund after a downgrade")) })
    await screen.findByText(/It depends on your plan/)

    const next = await screen.findByRole("complementary", { name: "Settings" })
    expect(within(next).getByRole("separator", { name: "Resize the panel" })).toHaveAttribute(
      "aria-valuenow",
      "816",
    )
  })

  it("open from their button once the person closed them, taking the focus", async () => {
    setWindowWidth(1600)
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    await settingsOpenedByItself()
    await closeSidePanel()
    await expectSettingsClosed()

    const opened = await openSettings()

    // Their tab in the side panel's row, which names them.
    await waitFor(() => expect(within(opened).getByRole("tab", { name: "Settings" })).toHaveFocus())
  })

  it("stay closed on a narrower window, where they would crowd the playground", async () => {
    setWindowWidth(1200)
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await screen.findByRole("button", { name: "Show the side panel" })
    expect(screen.queryByRole("complementary", { name: "Settings" })).not.toBeInTheDocument()
  })

  it("stay closed once the person closed them on this device", async () => {
    setWindowWidth(1600)
    window.localStorage.setItem("studio.settingsPanelOpen", "false")
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await screen.findByRole("button", { name: "Show the side panel" })
    expect(screen.queryByRole("complementary", { name: "Settings" })).not.toBeInTheDocument()
  })
})

describe("the settings of an agent the person left open on this device", () => {
  afterEach(() => vi.restoreAllMocks())

  it("open again at the width the person gave, leaving the focus on the page", async () => {
    setWindowWidth(1200)
    window.localStorage.setItem("studio.settingsPanelOpen", "true")
    window.localStorage.setItem("studio.sidePanelWidth", "500")
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const panel = await settingsOpenedByItself()
    expect(within(panel).getByRole("separator", { name: "Resize the panel" })).toHaveAttribute(
      "aria-valuenow",
      "500",
    )
    expect(panel.contains(document.activeElement)).toBe(false)
  })

  it("are kept closed for the next visits once the person closes them", async () => {
    window.localStorage.setItem("studio.settingsPanelOpen", "true")
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    await settingsOpenedByItself()

    await closeSidePanel()

    await expectSettingsClosed()
    expect(window.localStorage.getItem("studio.settingsPanelOpen")).toBe("false")
  })
})

/** The instructions of the main world's draft, before a test adds to them. */
const INSTRUCTIONS =
  "You are a helpful assistant. Answer the customer's questions about the product."

const expectSettingsClosed = () =>
  waitFor(() =>
    expect(screen.queryByRole("complementary", { name: "Settings" })).not.toBeInTheDocument(),
  )

/** Gives the model a temperature its rules refuse, and waits for the panel to say so. */
async function typeRefusedTemperature(panel: HTMLElement) {
  await userEvent.click(await within(panel).findByRole("tab", { name: "Model" }))
  const temperature = await within(panel).findByRole("spinbutton", { name: "Temperature" })
  await userEvent.clear(temperature)
  await userEvent.type(temperature, "9")
  await waitFor(() =>
    expect(within(panel).getByRole("status")).toHaveTextContent("Unsaved changes"),
  )
}

describe("the changes of the settings, when their panel goes away", () => {
  it("are saved at once when the panel closes from its tab, with no pause", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Instructions" }),
      " Be brief.",
    )
    await userEvent.click(closeButtonOfTab("Settings"))

    // The panel closes once the draft holds the change.
    await expectSettingsClosed()
    expect(world.settingsUpdates).toEqual([{ instructions: `${INSTRUCTIONS} Be brief.` }])
  })

  it("are saved at once when the panel closes from its shortcut or its own button", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    const instructions = await within(panel).findByRole("textbox", { name: "Instructions" })
    await userEvent.type(instructions, " One.")
    await userEvent.keyboard("{Meta>}{Control>}j{/Control}{/Meta}")
    await expectSettingsClosed()
    expect(world.settingsUpdates).toEqual([{ instructions: `${INSTRUCTIONS} One.` }])

    const reopened = await openSettings()
    await userEvent.type(
      await within(reopened).findByRole("textbox", { name: "Instructions" }),
      " Two.",
    )
    await closeSidePanel()
    await expectSettingsClosed()
    expect(world.settingsUpdates.at(-1)).toEqual({ instructions: `${INSTRUCTIONS} One. Two.` })
  })

  it("ask before the panel closes on a value the rules refuse, and are dropped on a yes", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()
    await typeRefusedTemperature(panel)

    await userEvent.click(closeButtonOfTab("Settings"))
    const question = await screen.findByRole("alertdialog", { name: "Unsaved changes" })
    expect(question).toHaveTextContent(
      "You have unsaved changes that will be lost. Do you want to discard them?",
    )
    // The person stays: the panel and the value are still there.
    await userEvent.click(within(question).getByRole("button", { name: "Cancel" }))
    expect(within(panel).getByRole("spinbutton", { name: "Temperature" })).toHaveValue(9)

    await userEvent.click(closeButtonOfTab("Settings"))
    await userEvent.click(
      within(await screen.findByRole("alertdialog", { name: "Unsaved changes" })).getByRole(
        "button",
        { name: "Discard" },
      ),
    )

    await expectSettingsClosed()
    expect(world.settingsUpdates).toEqual([])
  })

  it("ask before the panel closes on a save the API refused", async () => {
    const world = buildStudioWorld()
    server.use(
      mockRoute(StudioAgentSettingsRoutes.updateDraft, () => apiError(500)),
      ...worldHandlers(world),
    )
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Instructions" }),
      " One.",
    )
    // The save the close asks for is refused: the panel stays, and asks.
    await userEvent.click(closeButtonOfTab("Settings"))
    const question = await screen.findByRole("alertdialog", { name: "Unsaved changes" })
    await userEvent.click(within(question).getByRole("button", { name: "Cancel" }))
    expect(within(panel).getByRole("status")).toHaveTextContent("Unsaved changes")

    await userEvent.click(closeButtonOfTab("Settings"))
    await userEvent.click(
      within(await screen.findByRole("alertdialog", { name: "Unsaved changes" })).getByRole(
        "button",
        { name: "Discard" },
      ),
    )
    await expectSettingsClosed()
  })

  it("are saved before another page of the agent takes the place of the panel's page", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Instructions" }),
      " Be brief.",
    )
    await userEvent.click(screen.getByRole("link", { name: "Refund after a downgrade" }))

    // The panel of the conversation opens on the draft, which holds the change.
    expect(await screen.findByText(/It depends on your plan/)).toBeInTheDocument()
    expect(world.settingsUpdates).toEqual([{ instructions: `${INSTRUCTIONS} Be brief.` }])
    const next = screen.getByRole("complementary", { name: "Settings" })
    expect(await within(next).findByRole("textbox", { name: "Instructions" })).toHaveValue(
      `${INSTRUCTIONS} Be brief.`,
    )
  })

  it("ask before a page change drops a value the rules refuse", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()
    await typeRefusedTemperature(panel)

    await userEvent.click(screen.getByRole("link", { name: "Refund after a downgrade" }))
    const question = await screen.findByRole("alertdialog", { name: "Unsaved changes" })
    await userEvent.click(within(question).getByRole("button", { name: "Cancel" }))
    // The person stays on the page, with the value they typed.
    expect(within(panel).getByRole("spinbutton", { name: "Temperature" })).toHaveValue(9)
    expect(screen.queryByText(/It depends on your plan/)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole("link", { name: "Refund after a downgrade" }))
    await userEvent.click(
      within(await screen.findByRole("alertdialog", { name: "Unsaved changes" })).getByRole(
        "button",
        { name: "Discard" },
      ),
    )

    expect(await screen.findByText(/It depends on your plan/)).toBeInTheDocument()
    expect(world.settingsUpdates).toEqual([])
  })
})

const CONVERSATION = "Refund after a downgrade"
const OTHER_CONVERSATION = "Discount for a large team"

/** The main world, whose agent remembers a fact about the person: a conversation offers its memory. */
function buildRememberingWorld(): StudioWorld {
  const world = buildStudioWorld()
  const agent = required(world.agents[0], "the agent")
  world.memories[agent.id] = [buildMemory({ content: "Works in a team of five" })]
  return world
}

/**
 * Waits for the page of a conversation the person opened, whose first message is its title: the
 * sidebar's history alone names it before.
 */
const conversationShown = (title: string) =>
  waitFor(() => expect(screen.getAllByText(title).length).toBeGreaterThan(1), { timeout: 3000 })

describe("the settings of an agent, as a tab of the side panel", () => {
  it("opens the settings beside the memory, as two tabs", async () => {
    const world = buildRememberingWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))
    await openSettings()

    await openFromPanelMenu(/^Memory \(1\)/)

    const panel = await screen.findByRole("complementary", { name: "Memory" })
    expect(within(panel).getAllByRole("button", { name: /^Close the tab / })).toHaveLength(2)
    expect(sidePanelTab("Memory")).toHaveAttribute("aria-selected", "true")
    expect(sidePanelTab("Settings")).toHaveAttribute("aria-selected", "false")
    // What is open is a tab: the page's bar does not show it twice.
    expect(screen.queryByRole("button", { name: "Show the side panel" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Memory (1)" })).not.toBeInTheDocument()
  })

  it("shows the whole panel with the bar's one button, which leaves while it shows, on the tab in front last", async () => {
    const world = buildRememberingWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))
    // The bar has one button for the panel, which names its shortcut, and no button per tab.
    const show = await screen.findByRole("button", { name: "Show the side panel" })
    expect(show).toHaveAttribute("aria-keyshortcuts", expect.stringMatching(/\+J$/))
    expect(screen.queryByRole("button", { name: /^Memory/ })).not.toBeInTheDocument()
    await userEvent.click(show)
    // With no tab in front before, it opens on the settings.
    await screen.findByRole("complementary", { name: "Settings" })
    await openFromPanelMenu(/^Memory \(1\)/)
    await screen.findByRole("complementary", { name: "Memory" })

    // While the panel shows, the bar's button leaves: the panel's own row closes it.
    expect(screen.queryByRole("button", { name: "Show the side panel" })).not.toBeInTheDocument()
    await closeSidePanel()
    await waitFor(() => expect(screen.queryByRole("complementary")).not.toBeInTheDocument())

    await userEvent.click(screen.getByRole("button", { name: "Show the side panel" }))
    expect(await screen.findByRole("tab", { name: "Memory" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
  })

  it("closes the whole panel with ⌘J, and opens it again on the tab that was in front", async () => {
    const world = buildRememberingWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))
    await openSettings()
    await openFromPanelMenu(/^Memory \(1\)/)
    await screen.findByRole("complementary", { name: "Memory" })

    await userEvent.keyboard("{Meta>}{Control>}j{/Control}{/Meta}")
    await waitFor(() =>
      expect(screen.queryByRole("tab", { name: "Memory" })).not.toBeInTheDocument(),
    )
    expect(screen.queryByRole("tab", { name: "Settings" })).not.toBeInTheDocument()

    await userEvent.keyboard("{Meta>}{Control>}j{/Control}{/Meta}")
    await screen.findByRole("complementary", { name: "Memory" })
    expect(sidePanelTab("Memory")).toHaveAttribute("aria-selected", "true")
    expect(screen.queryByRole("tab", { name: "Settings" })).not.toBeInTheDocument()
  })

  it("keeps the settings' tab in its place and in front from one page of the agent to the next", async () => {
    const world = buildRememberingWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))
    const panel = await openSettings()
    await userEvent.click(await within(panel).findByRole("tab", { name: "Model" }))
    await openFromPanelMenu(/^Memory \(1\)/)
    await screen.findByRole("complementary", { name: "Memory" })
    await userEvent.click(sidePanelTab("Settings"))
    await waitFor(() => expect(sidePanelTab("Settings")).toHaveAttribute("aria-selected", "true"))

    await userEvent.click(screen.getByRole("link", { name: OTHER_CONVERSATION }))
    await conversationShown(OTHER_CONVERSATION)

    // The memory was the other conversation's: the settings are the panel's one tab, in front,
    // on the section the person was on.
    const next = await screen.findByRole("complementary", { name: "Settings" })
    await waitFor(() =>
      expect(within(next).getAllByRole("button", { name: /^Close the tab / })).toHaveLength(1),
    )
    expect(sidePanelTab("Settings")).toHaveAttribute("aria-selected", "true")
    expect(await within(next).findByRole("tab", { name: "Model" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
  })

  it("keeps the settings open while the next page of the agent loads", async () => {
    const world = buildStudioWorld()
    const agent = required(world.agents[0], "the agent")
    const slowSession = required(
      (world.conversationSessions[agent.id] ?? []).find(
        (session) => session.title === OTHER_CONVERSATION,
      ),
      "the conversation that loads slowly",
    )
    server.use(
      // The messages of the next conversation answer after the router shows its skeleton.
      mockRoute(StudioConversationsRoutes.getMessages, async ({ params }) => {
        if (params.agentSessionId === slowSession.id) await delay(500)
        return world.messages[params.agentSessionId] ?? []
      }),
      ...worldHandlers(world),
    )
    renderApp(sessionUrlOf(world, CONVERSATION))
    const panel = await openSettings()
    await userEvent.click(await within(panel).findByRole("tab", { name: "Model" }))

    await userEvent.click(screen.getByRole("link", { name: OTHER_CONVERSATION }))
    // The router shows the skeleton of the next page while its messages load, which has no role.
    await waitFor(() => expect(document.querySelector("[aria-busy='true']")).not.toBeNull())
    await conversationShown(OTHER_CONVERSATION)

    const next = await screen.findByRole("complementary", { name: "Settings" })
    expect(sidePanelTab("Settings")).toHaveAttribute("aria-selected", "true")
    expect(await within(next).findByRole("tab", { name: "Model" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
  })

  it("leaves the settings' tab open and in front when the person keeps a change that cannot be saved", async () => {
    const world = buildRememberingWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))
    await openSettings()
    await openFromPanelMenu(/^Memory \(1\)/)
    await userEvent.click(sidePanelTab("Settings"))
    const panel = await screen.findByRole("complementary", { name: "Settings" })
    await typeRefusedTemperature(panel)

    await userEvent.click(closeButtonOfTab("Settings"))
    await userEvent.click(
      within(await screen.findByRole("alertdialog", { name: "Unsaved changes" })).getByRole(
        "button",
        { name: "Cancel" },
      ),
    )
    expect(sidePanelTab("Settings")).toHaveAttribute("aria-selected", "true")
    expect(within(panel).getByRole("spinbutton", { name: "Temperature" })).toHaveValue(9)

    await closeSidePanel()
    await userEvent.click(
      within(await screen.findByRole("alertdialog", { name: "Unsaved changes" })).getByRole(
        "button",
        { name: "Cancel" },
      ),
    )

    // The memory, which asks nothing, closed; the settings stay in front, with the value.
    await waitFor(() =>
      expect(screen.queryByRole("tab", { name: "Memory" })).not.toBeInTheDocument(),
    )
    expect(sidePanelTab("Settings")).toHaveAttribute("aria-selected", "true")
    expect(within(panel).getByRole("spinbutton", { name: "Temperature" })).toHaveValue(9)
  })
})
