import {
  PRIORITY_CALLS_FEATURE_FLAG,
  StudioAgentSettingsRoutes,
} from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { RequestHandler } from "msw"
import { describe, expect, it } from "vitest"
import { buildStudioWorld, type StudioWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { agentUrlOf } from "@/test/studio-urls"

/** The pause of the autosave, then its request: longer than a query's usual wait. */
const AFTER_AUTOSAVE = { timeout: 3000 }

/** Opens the Model tab of the settings panel of the world's agent, and returns the panel. */
async function openModelTab(world: StudioWorld, ...overrides: RequestHandler[]) {
  server.use(...overrides, ...worldHandlers(world))
  renderApp(agentUrlOf(world))
  await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
  const panel = await screen.findByRole("complementary", { name: "Settings" })
  await userEvent.click(await within(panel).findByRole("tab", { name: "Model" }))
  return panel
}

/** Opens the list of models and picks one by its name. */
async function pickModel(panel: HTMLElement, name: string) {
  await userEvent.click(await within(panel).findByRole("button", { name: /^Model/ }))
  await userEvent.click(await screen.findByRole("option", { name: new RegExp(name) }))
}

describe("the model of an agent, in its settings", () => {
  it("shows the agent's model with the options it offers", async () => {
    const panel = await openModelTab(buildStudioWorld())

    expect(await within(panel).findByRole("button", { name: /^Model/ })).toHaveTextContent(
      "model-small",
    )
    expect(within(panel).getByRole("spinbutton", { name: "Temperature" })).toHaveValue(1)
    // No level is set yet: the menu says so, and offers the two levels of the model.
    await userEvent.click(
      within(panel).getByRole("button", { name: "Thinking level: Select thinking level" }),
    )
    expect(await screen.findAllByRole("menuitemradio")).toHaveLength(2)
    expect(screen.getByRole("menuitemradio", { name: "Low" })).toBeInTheDocument()
  })

  it("lists the models the project offers by vendor, with what matters to pick one", async () => {
    const panel = await openModelTab(buildStudioWorld())

    await userEvent.click(await within(panel).findByRole("button", { name: /^Model/ }))

    const options = await screen.findAllByRole("option")
    expect(options.map((option) => option.textContent)).toEqual([
      // The readable name over the technical id, which are the same for a model with no name here.
      "model-smallmodel-smallRecommendedAdjustable reasoning",
      "model-largemodel-largeOutside the EUAdjustable reasoning",
      "Team modelmodel-smallSelf-hosted",
    ])
    expect(screen.getByText("Google")).toBeInTheDocument()
    expect(screen.getByText("Models of this workspace")).toBeInTheDocument()
  })

  it("saves a picked model with its own default options, and the thinking level it accepts", async () => {
    const world = buildStudioWorld()
    const panel = await openModelTab(world)
    await userEvent.click(await within(panel).findByRole("button", { name: /^Thinking level/ }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "High" }))

    await pickModel(panel, "model-large")

    // The level the form held stays, since the picked model has it too: its other options
    // are its own defaults.
    await waitFor(
      () =>
        expect(world.settingsUpdates).toEqual([
          { model: "model-large", customModelId: null, providerOptions: { effort: "high" } },
        ]),
      AFTER_AUTOSAVE,
    )
    // The other model has a thinking level of three, and no temperature.
    expect(within(panel).queryByRole("spinbutton", { name: "Temperature" })).not.toBeInTheDocument()
    expect(within(panel).getByRole("button", { name: "Thinking level: High" })).toBeInTheDocument()
  })

  it("saves a model the workspace added, with the model it runs on", async () => {
    const world = buildStudioWorld()
    const [added] = world.agentModels.customModels
    const panel = await openModelTab(world)

    await pickModel(panel, "Team model")

    await waitFor(
      () =>
        expect(world.settingsUpdates).toEqual([{ model: "model-small", customModelId: added?.id }]),
      AFTER_AUTOSAVE,
    )
  })

  it("saves the temperature and the thinking level in the model's options", async () => {
    const world = buildStudioWorld()
    const panel = await openModelTab(world)

    await userEvent.click(await within(panel).findByRole("button", { name: /^Thinking level/ }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "High" }))

    await waitFor(
      () =>
        expect(world.settingsUpdates).toEqual([
          { providerOptions: { temperature: 1, thinkingConfig: { thinkingLevel: "high" } } },
        ]),
      AFTER_AUTOSAVE,
    )
  })

  it("offers the priority tier in a project that has it, for a model whose provider does", async () => {
    const world = buildStudioWorld()
    for (const project of world.projects) project.featureFlags = [PRIORITY_CALLS_FEATURE_FLAG]
    const panel = await openModelTab(world)

    await userEvent.click(await within(panel).findByRole("switch", { name: "Priority calls" }))
    await waitFor(
      () => expect(world.settingsUpdates).toEqual([{ priorityCallsEnabled: true }]),
      AFTER_AUTOSAVE,
    )

    // A model with no priority tier hides the toggle, and turns it off.
    await pickModel(panel, "model-large")
    await waitFor(
      () => expect(world.settingsUpdates.at(-1)).toMatchObject({ priorityCallsEnabled: false }),
      AFTER_AUTOSAVE,
    )
    expect(within(panel).queryByRole("switch", { name: "Priority calls" })).not.toBeInTheDocument()
  })

  it("clears a previously enabled tier when editing model options without the flag", async () => {
    const world = buildStudioWorld()
    for (const versions of Object.values(world.agentVersions)) {
      for (const version of versions) version.priorityCallsEnabled = true
    }
    const panel = await openModelTab(world)
    await userEvent.click(await within(panel).findByRole("button", { name: /^Thinking level/ }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Low" }))
    await waitFor(
      () => expect(world.settingsUpdates.at(-1)).toMatchObject({ priorityCallsEnabled: false }),
      AFTER_AUTOSAVE,
    )
  })

  it("offers no priority tier in a project without the feature", async () => {
    const panel = await openModelTab(buildStudioWorld())

    await within(panel).findByRole("button", { name: /^Model/ })
    expect(within(panel).queryByRole("switch", { name: "Priority calls" })).not.toBeInTheDocument()
  })

  it("says so when the project no longer offers the agent's model, which stays listed", async () => {
    const world = buildStudioWorld()
    for (const versions of Object.values(world.agentVersions)) {
      for (const version of versions) version.model = "model-retired"
    }
    const panel = await openModelTab(world)

    expect(
      await within(panel).findByText(
        "This model is no longer available. Select a new model from the list.",
      ),
    ).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole("button", { name: /^Model/ }))
    expect(await screen.findByRole("option", { name: /model-retired/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
  })

  it("warns above the page that the agent's model was retired, with the model to move to", async () => {
    const world = buildStudioWorld()
    for (const versions of Object.values(world.agentVersions)) {
      for (const version of versions) version.model = "model-retired"
    }
    await openModelTab(world)

    const warning = await screen.findByText(/^ACTION REQUIRED: model-retired was retired on/)
    expect(warning).toBeInTheDocument()
    expect(
      screen.getByText(
        "Runs on model-retired now fail. Update this agent to model-small and re-test it.",
      ),
    ).toBeInTheDocument()
  })

  it("says so when the models cannot load", async () => {
    const world = buildStudioWorld()
    const panel = await openModelTab(
      world,
      mockRoute(StudioAgentSettingsRoutes.getModels, () => apiError(503)),
    )

    expect(
      await within(panel).findByText("The models of this workspace could not load."),
    ).toBeInTheDocument()
  })
})
