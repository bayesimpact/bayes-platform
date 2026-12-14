import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildAgentSettingsWorld, buildStudioWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf } from "@/test/studio-urls"

/** Renders the page of an agent of the world with every feature, and returns the world. */
function renderSettingsWorld(agentName = "Helpful Assistant") {
  const world = buildAgentSettingsWorld()
  server.use(...worldHandlers(world))
  renderApp(agentUrlOf(world, agentName))
  return world
}

/** Opens the Embed sheet from the sidebar, and returns it. */
async function openEmbedSheet() {
  await userEvent.click(await screen.findByRole("button", { name: "Embed" }))
  return screen.findByRole("dialog", { name: "Embed" })
}

describe("the Embed button of the sidebar", () => {
  it("shows above Feedback for a conversation agent of a project that embeds its agents", async () => {
    renderSettingsWorld()

    const embed = await screen.findByRole("button", { name: "Embed" })
    const feedback = screen.getByRole("link", { name: "Feedback" })
    expect(embed.compareDocumentPosition(feedback) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("does not show in a project that does not embed its agents", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(await screen.findByRole("link", { name: "Feedback" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Embed" })).not.toBeInTheDocument()
  })

  it("opens the sheet from a link of the editor of apps/web to its Embed tab", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${agentUrlOf(world, "Helpful Assistant")}/edit?tab=embed`)

    const sheet = await screen.findByRole("dialog", { name: "Embed" })

    expect(router.state.location.search).toEqual({ embed: true })
    expect(await within(sheet).findByRole("switch", { name: "Enable embed" })).toBeChecked()
  })
})

describe("the changes of the Embed sheet", () => {
  it("ask before the sheet closes, and stay when the person does", async () => {
    renderSettingsWorld()
    const sheet = await openEmbedSheet()
    const title = await within(sheet).findByRole("textbox", { name: "Widget title" })
    await userEvent.type(title, "Ask us")

    await userEvent.keyboard("{Escape}")
    const question = await screen.findByRole("alertdialog", { name: "Unsaved changes" })
    await userEvent.click(within(question).getByRole("button", { name: "Cancel" }))

    expect(within(sheet).getByRole("textbox", { name: "Widget title" })).toHaveValue("Ask us")
  })

  it("are dropped when the person says so, and the sheet opens again on what was saved", async () => {
    renderSettingsWorld()
    const sheet = await openEmbedSheet()
    await userEvent.type(
      await within(sheet).findByRole("textbox", { name: "Widget title" }),
      "Ask us",
    )

    await userEvent.keyboard("{Escape}")
    const question = await screen.findByRole("alertdialog", { name: "Unsaved changes" })
    await userEvent.click(within(question).getByRole("button", { name: "Discard" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Embed" })).not.toBeInTheDocument(),
    )

    const reopened = await openEmbedSheet()
    expect(await within(reopened).findByRole("textbox", { name: "Widget title" })).toHaveValue("")
  })
})

describe("the Embed sheet", () => {
  /** Saves the sheet, through the confirmation its settings ask for. */
  const save = async (sheet: HTMLElement) => {
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }))
    const confirmation = await screen.findByRole("alertdialog", {
      name: "Apply these settings now?",
    })
    await userEvent.click(within(confirmation).getByRole("button", { name: "Save" }))
  }

  it("shows what to copy for the widget, and saves the sites and the public page", async () => {
    const world = renderSettingsWorld()
    const sheet = await openEmbedSheet()
    const agent = required(world.agents[0], "the agent")

    expect(await within(sheet).findByRole("textbox", { name: "Script tag" })).toHaveValue(
      '<script src="https://embed.example.org/launcher.js" data-token="embed-token-helpful-assistant"></script>',
    )
    expect(within(sheet).getByText("Empty list: any site can show the widget.")).toBeInTheDocument()
    await userEvent.type(
      within(sheet).getByRole("textbox", { name: "Allowed sites" }),
      "https://www.example.org/",
    )
    expect(within(sheet).getByText("Only these sites can show the widget.")).toBeInTheDocument()
    // The link of the public page shows once the page is on, with what it gives access to.
    expect(within(sheet).queryByRole("textbox", { name: "Public page" })).not.toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole("switch", { name: "Public page" }))
    expect(within(sheet).getByRole("textbox", { name: "Public page" })).toHaveValue(
      "https://embed.example.org/index.html?embedToken=embed-token-helpful-assistant&displayMode=drawer",
    )
    expect(within(sheet).getByText(/The link gives access/)).toBeInTheDocument()
    await save(sheet)

    await waitFor(() =>
      expect(world.embedConfigs[agent.id]).toEqual({
        embedToken: "embed-token-helpful-assistant",
        isEnabled: true,
        integrationMode: "widget",
        allowedOrigins: ["https://www.example.org"],
        isPublicPageEnabled: true,
        title: null,
        logoUrl: null,
        primaryColor: null,
        bannerText: null,
      }),
    )
    expect(world.settingsUpdates).toEqual([])
  })

  it("shows the API's base URL in the API mode, without the widget's own settings", async () => {
    const world = renderSettingsWorld()
    const sheet = await openEmbedSheet()
    const agent = required(world.agents[0], "the agent")

    await userEvent.click(await within(sheet).findByRole("radio", { name: /^API/ }))

    expect(within(sheet).getByRole("textbox", { name: "Base URL" })).toHaveValue(
      `${window.location.origin}/public/v1/agents/embed-token-helpful-assistant`,
    )
    expect(within(sheet).queryByRole("textbox", { name: "Script tag" })).not.toBeInTheDocument()
    expect(within(sheet).queryByRole("switch", { name: "Public page" })).not.toBeInTheDocument()
    expect(within(sheet).queryByRole("textbox", { name: "Widget title" })).not.toBeInTheDocument()
    expect(within(sheet).getByText("Empty list: any page can call the API.")).toBeInTheDocument()
    expect(within(sheet).getByText(/This filter is a first level of security/)).toBeInTheDocument()
    await save(sheet)

    await waitFor(() => expect(world.embedConfigs[agent.id]?.integrationMode).toBe("api"))
  })

  it("refuses an entry that is no site address, and saves nothing", async () => {
    const world = renderSettingsWorld()
    const sheet = await openEmbedSheet()
    const agent = required(world.agents[0], "the agent")
    const sites = await within(sheet).findByRole("textbox", { name: "Allowed sites" })

    await userEvent.type(sites, "example.org/help")
    await save(sheet)

    expect(
      await within(sheet).findByText(
        "Not a site address: example.org/help. Write each one as https://www.example.org, with no path.",
      ),
    ).toBeInTheDocument()
    expect(world.embedConfigs[agent.id]?.allowedOrigins).toEqual([])
    // The refusal goes once the person edits the list.
    await userEvent.type(sites, "x")
    expect(within(sheet).queryByText(/Not a site address/)).not.toBeInTheDocument()
  })

  it("hides its settings once turned off, and only turns the integration off", async () => {
    const world = renderSettingsWorld()
    const sheet = await openEmbedSheet()
    const agent = required(world.agents[0], "the agent")

    await userEvent.type(
      await within(sheet).findByRole("textbox", { name: "Widget title" }),
      "Ask us",
    )
    await userEvent.click(within(sheet).getByRole("switch", { name: "Enable embed" }))

    expect(within(sheet).queryByRole("radiogroup", { name: "Integration mode" })).toBeNull()
    expect(within(sheet).queryByRole("textbox", { name: "Allowed sites" })).toBeNull()
    await save(sheet)

    await waitFor(() => expect(world.embedConfigs[agent.id]?.isEnabled).toBe(false))
    expect(world.embedConfigs[agent.id]?.title).toBeNull()
  })
})
