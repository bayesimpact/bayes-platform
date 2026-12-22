import { StudioAgentSettingsRoutes } from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildAgentVersion } from "@/test/factories/agents.factory"
import {
  buildDocumentTagFilterWorld,
  buildStudioWorld,
} from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf, sessionUrlOf } from "@/test/studio-urls"

/** The main world, whose first version differs from the next ones by its instructions. */
function buildVersionsWorld() {
  const world = buildStudioWorld()
  const agent = required(world.agents[0], "the agent")
  const [draft, production] = world.agentVersions[agent.id] ?? []
  world.agentVersions[agent.id] = [
    required(draft, "the draft"),
    required(production, "the version in production"),
    buildAgentVersion({ revision: 1, instructions: "Answer in one sentence." }),
  ]
  return { world, agent, versionsOf: () => world.agentVersions[agent.id] ?? [] }
}

/** Opens the history from the menu of the versions, and returns its sheet. */
async function openHistoryFromMenu() {
  await userEvent.click(
    await screen.findByRole("button", { name: /^Settings version new messages run with/ }),
  )
  await userEvent.click(await screen.findByRole("menuitem", { name: "Version history" }))
  return screen.findByRole("dialog", { name: "Version history" })
}

/** Shows a version of the list in the right pane. */
const showVersion = (sheet: HTMLElement, name: RegExp) =>
  userEvent.click(within(sheet).getByRole("button", { name }))

describe("the history of an agent's versions", () => {
  it("opens on the version that wrote a reply, from the mark under that reply", async () => {
    const { world } = buildVersionsWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, "Refund after a downgrade"))

    const [mark] = await screen.findAllByRole(
      "button",
      { name: "Answered with version 2" },
      // The first page of a spec loads the app's code too: it takes longer than a query's wait.
      { timeout: 3000 },
    )
    await userEvent.click(required(mark, "the mark of the first reply"))

    const sheet = await screen.findByRole("dialog", { name: "Version history" })
    expect(await within(sheet).findByRole("heading", { name: /^Version 2/ })).toBeInTheDocument()
    expect(within(sheet).getByText("Spring release", { selector: "p" })).toBeInTheDocument()
  })

  it("opens on the draft from the menu of the versions, compared with production", async () => {
    const { world } = buildVersionsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const sheet = await openHistoryFromMenu()

    expect(await within(sheet).findByRole("heading", { name: /^Version 3/ })).toBeInTheDocument()
    expect(
      within(sheet).getByText("Showing changes from version 2 to version 3."),
    ).toBeInTheDocument()
    // The draft adds a greeting to the version in production.
    expect(within(sheet).getByRole("link", { name: "Greeting" })).toBeInTheDocument()
  })

  it("shows a change of the document tag filter among the changed fields", async () => {
    // The draft offers one more tag than the version in production, and takes it by default.
    const world = buildDocumentTagFilterWorld("Support")
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const sheet = await openHistoryFromMenu()

    expect(
      await within(sheet).findByRole("link", { name: "Conversation scope" }),
    ).toBeInTheDocument()
    expect(within(sheet).queryByText("No differences")).not.toBeInTheDocument()
  })

  it("lists every version, and shows what one changed against the one before it", async () => {
    const { world } = buildVersionsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const sheet = await openHistoryFromMenu()

    await showVersion(sheet, /^Version 2/)
    await userEvent.click(within(sheet).getByRole("button", { name: "Changes in this version" }))

    expect(
      await within(sheet).findByText("Showing changes from version 1 to version 2."),
    ).toBeInTheDocument()
    expect(within(sheet).getByRole("link", { name: "Instructions" })).toBeInTheDocument()
    expect(within(sheet).getByRole("button", { name: "Compare with production" })).toBeDisabled()
  })

  it("saves the draft as a version, with its name and in production when asked", async () => {
    const { world, versionsOf } = buildVersionsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const sheet = await openHistoryFromMenu()

    await userEvent.click(await within(sheet).findByRole("button", { name: "Save version" }))
    const dialog = await screen.findByRole("dialog", { name: "Save version 3?" })
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Version name" }), "Greeting")
    await userEvent.click(
      within(dialog).getByRole("checkbox", { name: "Put this version in production" }),
    )
    await userEvent.click(within(dialog).getByRole("button", { name: "Save version" }))

    await waitFor(() =>
      expect(
        versionsOf().map((version) => [version.revision, version.isDraft, version.isProduction]),
      ).toEqual([
        [3, false, true],
        [2, false, false],
        [1, false, false],
      ]),
    )
    expect(versionsOf()[0]?.name).toBe("Greeting")
  })

  it("puts a saved version in production after a confirmation, then closes", async () => {
    const { world, versionsOf } = buildVersionsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const sheet = await openHistoryFromMenu()

    await showVersion(sheet, /^Version 1/)
    await userEvent.click(within(sheet).getByRole("button", { name: "Put in production" }))
    const confirmation = await screen.findByRole("alertdialog", {
      name: "Put version 1 in production?",
    })
    expect(within(confirmation).getByText(/Version 2 leaves production/)).toBeInTheDocument()
    await userEvent.click(within(confirmation).getByRole("button", { name: "Put in production" }))

    await waitFor(() =>
      expect(versionsOf().find((version) => version.isProduction)?.revision).toBe(1),
    )
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Version history" })).not.toBeInTheDocument(),
    )
  })

  it("restores a version into the draft", async () => {
    const { world, versionsOf } = buildVersionsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const sheet = await openHistoryFromMenu()

    await showVersion(sheet, /^Version 1/)
    await userEvent.click(within(sheet).getByRole("button", { name: "Restore this version" }))
    const confirmation = await screen.findByRole("alertdialog", { name: "Restore version 1?" })
    await userEvent.click(
      within(confirmation).getByRole("button", { name: "Restore this version" }),
    )

    await waitFor(() =>
      expect(versionsOf().find((version) => version.isDraft)?.instructions).toBe(
        "Answer in one sentence.",
      ),
    )
  })

  it("reloads the full editor after restoring a version into the draft", async () => {
    const { world, versionsOf } = buildVersionsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/edit`)
    await screen.findByRole("textbox", { name: "Instructions" })
    await userEvent.click(screen.getByRole("button", { name: "Version history" }))
    const sheet = await screen.findByRole("dialog", { name: "Version history" })

    await within(sheet).findByRole("button", { name: /^Version 1/ })
    await showVersion(sheet, /^Version 1/)
    await userEvent.click(within(sheet).getByRole("button", { name: "Restore this version" }))
    const confirmation = await screen.findByRole("alertdialog", { name: "Restore version 1?" })
    await userEvent.click(
      within(confirmation).getByRole("button", { name: "Restore this version" }),
    )

    await waitFor(() =>
      expect(versionsOf().find((version) => version.isDraft)?.instructions).toBe(
        "Answer in one sentence.",
      ),
    )
    await userEvent.keyboard("{Escape}")
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Instructions" })).toHaveValue(
        "Answer in one sentence.",
      ),
    )
  })

  it("discards the draft, and keeps the version in production from being deleted", async () => {
    const { world, versionsOf } = buildVersionsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const sheet = await openHistoryFromMenu()

    await userEvent.click(await within(sheet).findByRole("button", { name: "Discard draft" }))
    const confirmation = await screen.findByRole("alertdialog", { name: "Discard the draft?" })
    await userEvent.click(within(confirmation).getByRole("button", { name: "Discard draft" }))

    await waitFor(() => expect(versionsOf().map((version) => version.revision)).toEqual([2, 1]))
    // The history now shows the newest saved version, the one in production.
    expect(await within(sheet).findByRole("heading", { name: /^Version 2/ })).toBeInTheDocument()
    expect(within(sheet).getByRole("button", { name: "Delete" })).toBeDisabled()
  })

  it("deletes a saved version that is neither the newest nor in production", async () => {
    const { world, versionsOf } = buildVersionsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const sheet = await openHistoryFromMenu()

    await showVersion(sheet, /^Version 1/)
    await userEvent.click(within(sheet).getByRole("button", { name: "Delete" }))
    const confirmation = await screen.findByRole("alertdialog", { name: "Delete version 1?" })
    await userEvent.click(within(confirmation).getByRole("button", { name: "Delete" }))

    await waitFor(() => expect(versionsOf().map((version) => version.revision)).toEqual([3, 2]))
  })

  it("only shows the versions to a person who may not change them", async () => {
    const { world, agent } = buildVersionsWorld()
    agent.permissions = []
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const sheet = await openHistoryFromMenu()

    expect(await within(sheet).findByRole("heading", { name: /^Version 3/ })).toBeInTheDocument()
    expect(within(sheet).queryByRole("button", { name: "Save version" })).not.toBeInTheDocument()
    expect(within(sheet).queryByRole("button", { name: "Discard draft" })).not.toBeInTheDocument()
  })
})

/** Opens the settings panel from the button of the page, and returns it. */
async function openSettings() {
  await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
  return screen.findByRole("complementary", { name: "Settings" })
}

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

describe("the history of the versions, while the settings hold changes", () => {
  it("opens once the draft holds a change that waited for its pause", async () => {
    const { world } = buildVersionsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Instructions" }),
      " Be brief.",
    )
    await userEvent.click(
      await screen.findByRole("button", { name: /^Settings version new messages run with/ }),
    )
    await userEvent.click(await screen.findByRole("menuitem", { name: "Version history" }))

    const sheet = await screen.findByRole("dialog", { name: "Version history" })
    expect(world.settingsUpdates).toHaveLength(1)
    // The menu opens the history on the version in production: the draft it lists holds the change.
    await showVersion(sheet, /^Version 3/)
    expect(await within(sheet).findByRole("heading", { name: /^Version 3/ })).toBeInTheDocument()
    expect(within(sheet).getByRole("link", { name: "Instructions" })).toBeInTheDocument()
  })

  it("stays closed on a change the settings cannot save, and says to fix it first", async () => {
    const { world } = buildVersionsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettings()
    await typeRefusedTemperature(panel)

    await userEvent.click(
      await screen.findByRole("button", { name: /^Settings version new messages run with/ }),
    )
    await userEvent.click(await screen.findByRole("menuitem", { name: "Version history" }))

    expect(
      await screen.findByText("Fix the unsaved changes before you manage versions"),
    ).toBeInTheDocument()
    expect(screen.queryByRole("dialog", { name: "Version history" })).not.toBeInTheDocument()
  })

  it("stays closed on a save the API refused, which the history waited for", async () => {
    const { world } = buildVersionsWorld()
    server.use(
      mockRoute(StudioAgentSettingsRoutes.updateDraft, () => apiError(500)),
      ...worldHandlers(world),
    )
    renderApp(agentUrlOf(world))
    const panel = await openSettings()

    await userEvent.type(
      await within(panel).findByRole("textbox", { name: "Instructions" }),
      " Be brief.",
    )
    await userEvent.click(
      await screen.findByRole("button", { name: /^Settings version new messages run with/ }),
    )
    await userEvent.click(await screen.findByRole("menuitem", { name: "Version history" }))

    expect(
      await screen.findByText("Fix the unsaved changes before you manage versions"),
    ).toBeInTheDocument()
    expect(screen.queryByRole("dialog", { name: "Version history" })).not.toBeInTheDocument()
    expect(within(panel).getByRole("status")).toHaveTextContent("Unsaved changes")
  })
})
