import { StudioAgentSettingsRoutes } from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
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
import { agentUrlOf, sessionUrlOf } from "@/test/studio-urls"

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

  it("say why the API refuses a change, and try again on a new change", async () => {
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
    // Why the save failed, as the API says it, above the fields.
    expect(within(panel).getByRole("alert")).toHaveTextContent("This change could not be saved")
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

  it("name the version in production at the foot, and open the history of the versions", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    await userEvent.click(await within(panel).findByRole("button", { name: /In production v2/ }))

    expect(await screen.findByRole("dialog", { name: "Version history" })).toBeInTheDocument()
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

  it("say so when the settings cannot load", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Writing Helper"))

    const panel = await openSettings()

    // The world holds no version of this agent's settings.
    expect(
      await within(panel).findByText("The settings of this agent could not load."),
    ).toBeInTheDocument()
  })
})
