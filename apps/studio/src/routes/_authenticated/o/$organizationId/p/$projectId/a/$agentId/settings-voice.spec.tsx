import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildStudioWorld, type StudioWorld } from "@/test/factories/studio-world.factory"
import { stubMicrophone } from "@/test/microphone"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { agentUrlOf } from "@/test/studio-urls"

/** The pause of the autosave, then its request: longer than a query's usual wait. */
const AFTER_AUTOSAVE = { timeout: 3000 }

/** Opens the Model tab of the settings panel of the world's agent, and returns the panel. */
async function openModelTab(world: StudioWorld) {
  server.use(...worldHandlers(world))
  renderApp(agentUrlOf(world))
  await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
  const panel = await screen.findByRole("complementary", { name: "Settings" })
  await userEvent.click(await within(panel).findByRole("tab", { name: "Model" }))
  return panel
}

describe("the voice of an agent, in its settings", () => {
  it("shows the microphone in the playground once the dictation is saved", async () => {
    const removeMicrophone = stubMicrophone()
    try {
      const panel = await openModelTab(buildStudioWorld())
      expect(screen.queryByRole("button", { name: "Dictate your message" })).not.toBeInTheDocument()

      await userEvent.click(await within(panel).findByRole("switch", { name: "Dictation" }))

      expect(
        await screen.findByRole("button", { name: "Dictate your message" }, AFTER_AUTOSAVE),
      ).toBeInTheDocument()
    } finally {
      removeMicrophone()
    }
  })

  it("lists the transcription models the workspace offers, then those it added", async () => {
    const panel = await openModelTab(buildStudioWorld())

    await userEvent.click(await within(panel).findByRole("switch", { name: "Dictation" }))
    await userEvent.click(within(panel).getByRole("button", { name: /^Transcription model/ }))

    const options = await screen.findAllByRole("option")
    // The model the workspace no longer offers and the voice models are left out.
    expect(options.map((option) => option.textContent)).toEqual([
      "Transcription Smalltranscription-small",
      "Team transcriptiontranscription-smallSelf-hosted",
    ])
  })

  it("saves the dictation on the first model offered, then on a model the workspace added", async () => {
    const world = buildStudioWorld()
    const [added] = world.agentModels.speechCustomModels
    const panel = await openModelTab(world)

    await userEvent.click(await within(panel).findByRole("switch", { name: "Dictation" }))
    await waitFor(
      () =>
        expect(world.settingsUpdates).toEqual([
          { dictationModel: "transcription-small", dictationCustomModelId: null },
        ]),
      AFTER_AUTOSAVE,
    )

    await userEvent.click(within(panel).getByRole("button", { name: /^Transcription model/ }))
    await userEvent.click(await screen.findByRole("option", { name: /Team transcription/ }))
    await waitFor(
      () =>
        expect(world.settingsUpdates.at(-1)).toEqual({
          dictationModel: "transcription-small",
          dictationCustomModelId: added?.id,
        }),
      AFTER_AUTOSAVE,
    )
  })

  it("turns the reading aloud off with no model", async () => {
    const world = buildStudioWorld()
    for (const versions of Object.values(world.agentVersions)) {
      for (const version of versions) version.readAloudModel = "voice-small"
    }
    const panel = await openModelTab(world)

    const readAloud = await within(panel).findByRole("switch", { name: "Read replies aloud" })
    expect(readAloud).toBeChecked()
    await userEvent.click(readAloud)

    await waitFor(
      () =>
        expect(world.settingsUpdates).toEqual([
          { readAloudModel: null, readAloudCustomModelId: null },
        ]),
      AFTER_AUTOSAVE,
    )
  })

  it("keeps a switch off when the workspace offers no model for its task", async () => {
    const world = buildStudioWorld()
    world.agentModels.speechModels = world.agentModels.speechModels.filter(
      (speechModel) => speechModel.task !== "synthesis",
    )
    const panel = await openModelTab(world)

    expect(
      await within(panel).findByRole("switch", { name: "Read replies aloud" }),
    ).toHaveAttribute("aria-disabled", "true")
    expect(within(panel).getByRole("switch", { name: "Dictation" })).not.toHaveAttribute(
      "aria-disabled",
      "true",
    )
    expect(
      within(panel).getByText(
        "The workspace has no speech synthesis model. An administrator of the platform can turn one on.",
      ),
    ).toBeInTheDocument()
  })
})
