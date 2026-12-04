import { StudioAgentSettingsRoutes, StudioAgentsRoutes } from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  buildAgentSettingsWorld,
  buildPromptVariablesWorld,
  buildSeveralProjectsWorld,
  buildStudioWorld,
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
  await userEvent.click(await screen.findByRole("button", { name: "Settings" }))
  return screen.findByRole("complementary", { name: "Agent Settings" })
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

  it("open and close with their shortcut, from a field too", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    await screen.findByRole("button", { name: "Settings" })

    // ⌘J on an Apple system, Ctrl+J elsewhere: the keys of both, whichever system runs the tests.
    await userEvent.keyboard("{Meta>}{Control>}j{/Control}{/Meta}")
    const panel = await screen.findByRole("complementary", { name: "Agent Settings" })

    await userEvent.click(await within(panel).findByRole("textbox", { name: "Instructions" }))
    await userEvent.keyboard("{Meta>}{Control>}j{/Control}{/Meta}")
    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: "Agent Settings" }),
      ).not.toBeInTheDocument(),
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
      mockRoute(StudioAgentSettingsRoutes.updateDraft, () => apiError(500), { once: true }),
      ...worldHandlers(world),
    )
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Instructions" }),
      " One.",
    )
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

  it("stay open when the first message opens the conversation, and close from their button", async () => {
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
    expect(screen.getByRole("complementary", { name: "Agent Settings" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Settings" }))
    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: "Agent Settings" }),
      ).not.toBeInTheDocument(),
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
  return screen.getByRole("complementary", { name: "Agent Settings" })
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

    const next = await screen.findByRole("complementary", { name: "Agent Settings" })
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
    const panel = await settingsOpenedByItself()
    await userEvent.click(within(panel).getByRole("button", { name: "Close the panel" }))
    await expectSettingsClosed()

    const opened = await openSettings()

    expect(within(opened).getByRole("heading", { name: "Agent Settings" })).toHaveFocus()
  })

  it("stay closed on a narrower window, where they would crowd the playground", async () => {
    setWindowWidth(1200)
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await screen.findByRole("button", { name: "Settings" })
    expect(screen.queryByRole("complementary", { name: "Agent Settings" })).not.toBeInTheDocument()
  })

  it("stay closed once the person closed them on this device", async () => {
    setWindowWidth(1600)
    window.localStorage.setItem("studio.settingsPanelOpen", "false")
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await screen.findByRole("button", { name: "Settings" })
    expect(screen.queryByRole("complementary", { name: "Agent Settings" })).not.toBeInTheDocument()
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
    const panel = await settingsOpenedByItself()

    await userEvent.click(within(panel).getByRole("button", { name: "Close the panel" }))

    await expectSettingsClosed()
    expect(window.localStorage.getItem("studio.settingsPanelOpen")).toBe("false")
  })
})

/** The instructions of the main world's draft, before a test adds to them. */
const INSTRUCTIONS =
  "You are a helpful assistant. Answer the customer's questions about the product."

const expectSettingsClosed = () =>
  waitFor(() =>
    expect(screen.queryByRole("complementary", { name: "Agent Settings" })).not.toBeInTheDocument(),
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
  it("are saved at once when the panel closes from its button, with no pause", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Instructions" }),
      " Be brief.",
    )
    await userEvent.click(screen.getByRole("button", { name: "Settings" }))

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
    await userEvent.click(within(reopened).getByRole("button", { name: "Close the panel" }))
    await expectSettingsClosed()
    expect(world.settingsUpdates.at(-1)).toEqual({ instructions: `${INSTRUCTIONS} One. Two.` })
  })

  it("ask before the panel closes on a value the rules refuse, and are dropped on a yes", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()
    await typeRefusedTemperature(panel)

    await userEvent.click(screen.getByRole("button", { name: "Settings" }))
    const question = await screen.findByRole("alertdialog", { name: "Unsaved changes" })
    expect(question).toHaveTextContent(
      "You have unsaved changes that will be lost. Do you want to discard them?",
    )
    // The person stays: the panel and the value are still there.
    await userEvent.click(within(question).getByRole("button", { name: "Cancel" }))
    expect(within(panel).getByRole("spinbutton", { name: "Temperature" })).toHaveValue(9)

    await userEvent.click(screen.getByRole("button", { name: "Settings" }))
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
    await userEvent.click(screen.getByRole("button", { name: "Settings" }))
    const question = await screen.findByRole("alertdialog", { name: "Unsaved changes" })
    await userEvent.click(within(question).getByRole("button", { name: "Cancel" }))
    expect(within(panel).getByRole("status")).toHaveTextContent("Unsaved changes")

    await userEvent.click(screen.getByRole("button", { name: "Settings" }))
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
    const next = screen.getByRole("complementary", { name: "Agent Settings" })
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
