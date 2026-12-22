import { closeSidePanel } from "@bayes-platform/app-ui/testing/side-panel"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, onTestFinished, vi } from "vitest"
import {
  buildAgentSettingsWorld,
  buildDocumentTagFilterSettingsWorld,
  buildStudioWorld,
} from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { agentUrlOf, routerPathOf } from "@/test/studio-urls"

const findPanel = () => screen.findByRole("complementary", { name: "Settings" })

/**
 * Waits for the panel to show a tab, and returns the panel: a panel opened by its URL shows its
 * skeleton first, and a tab that follows a list shows once the list is read.
 */
async function findPanelOnTab(tabName: string) {
  await waitFor(() =>
    expect(
      within(screen.getByRole("complementary", { name: "Settings" })).getByRole("tab", {
        name: tabName,
      }),
    ).toHaveAttribute("aria-selected", "true"),
  )
  return findPanel()
}

describe("a link to the settings of an agent", () => {
  it("opens the panel on the tab it names", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}?settings=true&tab=model`)

    const panel = await findPanelOnTab("Model")

    expect(
      await within(panel).findByRole("spinbutton", { name: "Temperature" }),
    ).toBeInTheDocument()
  })

  it("is spent once the person closes the panel, so a reload finds it closed", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${agentUrlOf(world)}?settings=true&tab=model`)
    await findPanelOnTab("Model")

    await closeSidePanel()

    await waitFor(() => expect(router.state.location.search).toEqual({}))
  })

  it("opens the panel on its first tab for a tab no agent has", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}?settings=true&tab=billing`)

    await findPanelOnTab("General")
  })

  it("opens the panel on its first tab for a tab this agent does not have", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    // The project of the main world does not embed its agents.
    renderApp(`${agentUrlOf(world)}?settings=true&tab=embed`)

    const panel = await findPanelOnTab("General")

    expect(within(panel).queryByRole("tab", { name: "Embed" })).not.toBeInTheDocument()
  })
})

describe("the tab of the settings, in the URL", () => {
  it("is the tab the person picks, and leaves the URL when the panel closes", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))
    await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
    const panel = await findPanel()

    await userEvent.click(await within(panel).findByRole("tab", { name: "Tools" }))
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: "tools" }))

    await closeSidePanel()
    await waitFor(() => expect(router.state.location.search).toEqual({}))
    // The panel opens again on its first tab, from the bar's button, back once the panel closed.
    await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
    await findPanelOnTab("General")
  })

  it("follows the person from one page of the agent to the next", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))
    await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
    await userEvent.click(await within(await findPanel()).findByRole("tab", { name: "Tools" }))

    await userEvent.click(screen.getByRole("link", { name: "Refund after a downgrade" }))

    expect(await screen.findByText(/It depends on your plan/)).toBeInTheDocument()
    expect(router.state.location.search).toEqual({ tab: "tools" })
    await findPanelOnTab("Tools")
  })
})

describe("the full-page agent editor", () => {
  async function findEditorOnTab(name: string) {
    const editor = await screen.findByRole("region", { name: "Settings" })
    await waitFor(() =>
      expect(within(editor).getByRole("tab", { name })).toHaveAttribute("aria-selected", "true"),
    )
    return editor
  }

  it("opens without a chat or side panel and links back to the agent in Studio", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${agentUrlOf(world)}/edit`)
    await findEditorOnTab("General")
    expect(router.state.location.pathname).toBe(`${routerPathOf(agentUrlOf(world))}/edit`)
    expect(screen.queryByRole("complementary", { name: "Settings" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Switch agent/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "New conversation" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /the sidebar/ })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute(
      "href",
      `/studio${routerPathOf(agentUrlOf(world))}`,
    )
    expect(screen.queryByRole("button", { name: "Embed" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("tab", { name: "Model" }))
    await findEditorOnTab("Model")
  })

  it("saves pending instructions before Back leaves the editor for Studio", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const savedAtNavigation: typeof world.settingsUpdates = []
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => {
      savedAtNavigation.push(...world.settingsUpdates)
    })
    onTestFinished(() => {
      assign.mockRestore()
    })
    renderApp(`${agentUrlOf(world)}/edit`)
    await findEditorOnTab("General")
    const field = await screen.findByRole("textbox", { name: "Instructions" })
    await userEvent.type(field, " Be concise.")
    expect(world.settingsUpdates).toHaveLength(0)
    await userEvent.click(screen.getByRole("link", { name: "Back" }))
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(`/studio${routerPathOf(agentUrlOf(world))}`),
    )
    expect(savedAtNavigation).toEqual([{ instructions: expect.stringMatching(/ Be concise\.$/) }])
  })

  it("opens the production revision beside the name even while editing a draft", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, "Helpful Assistant")}/edit`)
    await findEditorOnTab("General")
    expect(screen.getByText("First release")).toBeVisible()
    await userEvent.click(screen.getByRole("button", { name: "In production v1" }))
    const history = await screen.findByRole("dialog", { name: "Version history" })
    expect(await within(history).findByRole("heading", { name: /^Version 1/ })).toBeVisible()
  })

  const editorFlags = [
    "agent-prompt-variables",
    "llm-priority-calls",
    "embedding-models",
    "agent-memory",
    "agent-mcp",
    "agent-orchestration",
    "agent-embed",
  ]
  const flagSets = [[], editorFlags, ...editorFlags.map((flag) => [flag])]
  it.each(
    ["Helpful Assistant", "Document Reader"].flatMap((name) =>
      flagSets.map((flags) => ({ name, flags })),
    ),
  )("shows $name settings with $flags", async ({ name, flags }) => {
    const world = buildAgentSettingsWorld()
    const chat = name === "Helpful Assistant"
    for (const project of world.projects) project.featureFlags = flags
    for (const versions of Object.values(world.agentVersions)) {
      for (const version of versions) version.instructions = "Use {{language}}."
    }
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, name)}/edit?tab=mcpServers`)
    const editor = within(
      await findEditorOnTab(flags.includes("agent-mcp") ? "MCP Servers" : "General"),
    )
    await userEvent.click(editor.getByRole("tab", { name: "General" }))
    expect(editor.queryByRole("heading", { name: "Prompt variables" }) !== null).toBe(
      flags.includes("agent-prompt-variables"),
    )
    expect(editor.queryByRole("textbox", { name: "Greeting" }) !== null).toBe(chat)
    expect(editor.queryByRole("button", { name: "Embed" }) !== null).toBe(
      chat && flags.includes("agent-embed"),
    )
    expect(editor.queryByRole("button", { name: "Conversation categories" }) !== null).toBe(chat)
    expect(editor.queryByRole("tab", { name: "MCP Servers" }) !== null).toBe(
      flags.includes("agent-mcp"),
    )
    expect(editor.queryByRole("tab", { name: "Orchestration" }) !== null).toBe(
      chat && flags.includes("agent-orchestration"),
    )
    expect(editor.queryByRole("tab", { name: "Output" }) !== null).toBe(!chat)
    expect(editor.queryByRole("tab", { name: "Sources" }) !== null).toBe(chat)
    expect(editor.queryByRole("tab", { name: "Tools" }) !== null).toBe(chat)
    await userEvent.click(editor.getByRole("tab", { name: "Model" }))
    await editor.findByRole("spinbutton", { name: "Temperature" })
    expect(editor.queryByRole("switch", { name: "Priority calls" }) !== null).toBe(
      flags.includes("llm-priority-calls"),
    )
    expect(editor.queryByRole("button", { name: /^Embedding model:/ }) !== null).toBe(
      flags.includes("embedding-models"),
    )
    expect(editor.queryByRole("switch", { name: "Dictation" }) !== null).toBe(chat)
    expect(editor.queryByRole("switch", { name: "Read replies aloud" }) !== null).toBe(chat)
    if (chat) {
      await userEvent.click(editor.getByRole("tab", { name: "Tools" }))
      expect(editor.queryByRole("button", { name: /^Memory/ }) !== null).toBe(
        flags.includes("agent-memory"),
      )
    } else {
      expect(screen.getByText("Not in production")).toBeVisible()
    }
  })

  it("saves the conversation scope from the full Sources page and explains it in Embed", async () => {
    const world = buildDocumentTagFilterSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, "Helpful Assistant")}/edit?tab=sources`)
    const editor = within(await findEditorOnTab("Sources"))
    expect(editor.getByRole("link", { name: "Resource libraries" })).toHaveAttribute(
      "href",
      expect.stringMatching(/[/]resource-libraries$/),
    )
    await userEvent.click(await editor.findByRole("button", { name: "Default: Pricing" }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Support" }))
    await userEvent.click(editor.getByRole("button", { name: "Embed" }))
    const sheet = await screen.findByRole("dialog", { name: "Embed" })
    expect(await within(sheet).findByText(/data-variables=.*conversation scope/)).toBeVisible()
    await waitFor(
      () =>
        expect(world.settingsUpdates.at(-1)).toEqual({
          documentTagFilter: {
            tagIds: world.documentTags
              .filter((tag) => ["Pricing", "Support"].includes(tag.name))
              .map((tag) => tag.id),
            defaultTagId: world.documentTags.find((tag) => tag.name === "Support")?.id,
          },
        }),
      { timeout: 3000 },
    )
  })

  it("groups the editor actions with the settings tabs and opens Embed", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, "Helpful Assistant")}/edit`)
    const editor = within(await findEditorOnTab("General"))
    for (const name of ["Rename agent", "Conversation categories", "Embed"]) {
      expect(await editor.findByRole("button", { name })).toBeVisible()
    }
    const history = editor.getByRole("button", { name: "Version history" })
    expect(editor.getByRole("status")).toAppearBefore(history)
    expect(history).toAppearBefore(editor.getByRole("tablist"))
    await userEvent.click(editor.getByRole("button", { name: "Embed" }))
    expect(await screen.findByRole("dialog", { name: "Embed" })).toBeVisible()
  })

  it("opens the tab its link names, under the name the tab has here", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${agentUrlOf(world, "Helpful Assistant")}/edit?tab=orchestration`)

    const panel = await findEditorOnTab("Orchestration")

    expect(router.state.location.search).toEqual({ tab: "subAgents" })
    expect(await within(panel).findByRole("textbox", { name: "Tool name" })).toBeInTheDocument()
  })

  it("opens a tab that waits for its list, once the list is read", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, "Helpful Assistant")}/edit?tab=mcpServers`)

    const panel = await findEditorOnTab("MCP Servers")

    expect(await within(panel).findByText("Ticket tracker")).toBeInTheDocument()
  })

  it.each([
    ["Document Reader", "output", "Output"],
    ["Helpful Assistant", "tools", "Tools"],
  ])("keeps unfinished JSON across tabs for %s", async (name, tab, label) => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, name)}/edit?tab=${tab}`)
    const editor = within(await findEditorOnTab(label))
    await userEvent.click(editor.getByRole("tab", { name: "Advanced mode" }))
    const json = editor.getByRole("textbox", { name: "JSON Schema" })
    await userEvent.clear(json)
    await userEvent.type(json, "unfinished")
    expect(editor.getByRole("tab", { name: "Visual editor" })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
    await userEvent.click(editor.getByRole("tab", { name: "General" }))
    await userEvent.click(editor.getByRole("tab", { name: label }))
    const restored = await editor.findByRole("textbox", { name: "JSON Schema" })
    expect(restored).toHaveValue("unfinished")
    expect(world.settingsUpdates).toEqual([])
    await userEvent.clear(restored)
    await userEvent.paste('{"type":"object","properties":{}}')
    await userEvent.click(editor.getByRole("tab", { name: "Visual editor" }))
    expect(editor.getByRole("tab", { name: "Visual editor" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await waitFor(
      () =>
        expect(world.settingsUpdates.at(-1)?.outputJsonSchema).toEqual({
          type: "object",
          properties: {},
        }),
      { timeout: 3000 },
    )
  })

  it("saves the other settings while the JSON is unfinished", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, "Document Reader")}/edit?tab=output`)
    const editor = within(await findEditorOnTab("Output"))
    await userEvent.click(editor.getByRole("tab", { name: "Advanced mode" }))
    const json = editor.getByRole("textbox", { name: "JSON Schema" })
    await userEvent.clear(json)
    await userEvent.type(json, "unfinished")

    await userEvent.click(editor.getByRole("tab", { name: "General" }))
    await userEvent.type(await editor.findByRole("textbox", { name: "Instructions" }), " One.")
    await waitFor(
      () =>
        expect(world.settingsUpdates).toEqual([{ instructions: expect.stringMatching(/ One\.$/) }]),
      { timeout: 3000 },
    )

    // The text waits where it was typed, still unsaved.
    await userEvent.click(editor.getByRole("tab", { name: "Output" }))
    expect(await editor.findByRole("textbox", { name: "JSON Schema" })).toHaveValue("unfinished")
  })

  it("lets a new extraction agent start with its first field", async () => {
    const world = buildAgentSettingsWorld()
    for (const versions of Object.values(world.agentVersions)) {
      for (const version of versions) delete version.outputJsonSchema
    }
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, "Document Reader")}/edit?tab=output`)
    const editor = within(await findEditorOnTab("Output"))
    await userEvent.click(editor.getByRole("button", { name: "Add field" }))
    await userEvent.type(editor.getByRole("textbox", { name: "Field name" }), "title")
    await waitFor(
      () =>
        expect(world.settingsUpdates.at(-1)?.outputJsonSchema?.properties).toEqual({
          title: { type: "string" },
        }),
      { timeout: 3000 },
    )
  })

  it("opens advanced instructions for an extraction agent and returns to plain text", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, "Document Reader")}/edit`)
    const editor = within(await findEditorOnTab("General"))
    const toggle = await editor.findByRole("switch", { name: "Advanced mode" })
    await userEvent.click(toggle)
    expect(editor.queryByRole("textbox", { name: "Instructions" })).not.toBeInTheDocument()
    await userEvent.click(toggle)
    expect(editor.getByRole("textbox", { name: "Instructions" })).toBeVisible()
  })

  it("opens the settings of an extraction agent on their own page", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${agentUrlOf(world, "Document Reader")}/edit?tab=output`)

    await findEditorOnTab("Output")
    expect(router.state.location.pathname).toBe(
      `${routerPathOf(agentUrlOf(world, "Document Reader"))}/edit`,
    )
  })
})
