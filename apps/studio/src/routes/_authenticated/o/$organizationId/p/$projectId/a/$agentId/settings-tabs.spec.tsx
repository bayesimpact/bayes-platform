import { DOCUMENT_UPDATE_PERMISSION } from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import {
  buildAgentSettingsWorld,
  buildDocumentTagFilterSettingsWorld,
  buildStudioWorld,
} from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf } from "@/test/studio-urls"

/** Opens the settings panel on one of its tabs, and returns the panel. */
async function openSettingsTab(tabName: string) {
  await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
  const panel = await screen.findByRole("complementary", { name: "Settings" })
  await userEvent.click(await within(panel).findByRole("tab", { name: tabName }))
  return panel
}

/** Renders the page of an agent of the world with every feature, and returns the world. */
function renderSettingsWorld(agentName = "Helpful Assistant") {
  const world = buildAgentSettingsWorld()
  server.use(...worldHandlers(world))
  renderApp(agentUrlOf(world, agentName))
  return world
}

/**
 * The names of the settings' sections: those of their own list, apart from the side panel's
 * tabs and the sub-tabs of a section.
 */
const tabNamesOf = (panel: HTMLElement) =>
  within(within(panel).getByRole("tablist", { name: "Sections of the settings" }))
    .getAllByRole("tab")
    .map((tab) => tab.textContent)

/** The pause of the autosave, then its request: longer than a query's usual wait. */
const AFTER_AUTOSAVE = { timeout: 3000 }

describe("the tabs of an agent's settings", () => {
  it("are those of a conversation agent, with the tabs the project's features open", async () => {
    renderSettingsWorld()

    const panel = await openSettingsTab("General")

    expect(tabNamesOf(panel)).toEqual([
      "General",
      "Model",
      "Sources",
      "Tools",
      "MCP Servers",
      "Orchestration",
    ])
  })

  it("leave out what a project without these features does not have", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const panel = await openSettingsTab("Tools")

    expect(tabNamesOf(panel)).toEqual(["General", "Model", "Sources", "Tools"])
    expect(within(panel).queryByRole("button", { name: /^Memory/ })).not.toBeInTheDocument()
  })

  it("are those of an extraction agent: its output in place of the conversation's tabs", async () => {
    renderSettingsWorld("Document Reader")

    const panel = await openSettingsTab("Output")

    expect(tabNamesOf(panel)).toEqual(["General", "Model", "Output", "MCP Servers"])
    expect(within(panel).getAllByRole("textbox", { name: "Field name" })).toHaveLength(2)
  })
})

describe("the General tab", () => {
  it("opens on a draft the API names null", async () => {
    const world = buildAgentSettingsWorld()
    const agent = required(world.agents[0], "the agent")
    world.agentVersions[agent.id] = (world.agentVersions[agent.id] ?? []).map((version) =>
      version.isDraft ? { ...version, name: null } : version,
    )
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const panel = await openSettingsTab("General")

    expect(await within(panel).findByRole("textbox", { name: "Instructions" })).toBeInTheDocument()
  })
})

describe("the Model tab", () => {
  it("offers the embedding models the project finished embedding with", async () => {
    const world = renderSettingsWorld()
    const panel = await openSettingsTab("Model")

    await userEvent.click(
      await within(panel).findByRole("button", { name: "Embedding model: embedding-small" }),
    )
    expect(screen.queryByRole("menuitemradio", { name: "embedding-next" })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "embedding-large" }))

    await waitFor(
      () => expect(world.settingsUpdates).toEqual([{ embeddingModel: "embedding-large" }]),
      AFTER_AUTOSAVE,
    )
  })
})

describe("the embedding models of the project, in the Model tab", () => {
  it("enables a model of the platform, which starts the embedding of the documents", async () => {
    const world = renderSettingsWorld()
    const panel = await openSettingsTab("Model")

    await userEvent.click(await within(panel).findByRole("button", { name: "Manage models" }))
    const [enable] = await screen.findAllByRole("button", { name: "Enable" })
    await userEvent.click(required(enable, "the button of the first model"))

    expect(
      await screen.findByText(
        "Embedding model gemini-embedding-001 enabled, re-embedding documents",
      ),
    ).toBeInTheDocument()
    expect(world.embeddingModels.at(-1)).toMatchObject({
      modelName: "gemini-embedding-001",
      status: "pending",
    })
    // The model shows that it waits, in place of the button.
    expect(await screen.findByText("Pending")).toBeInTheDocument()
  })

  it("is not offered to a person who may not change the project's documents", async () => {
    const world = buildAgentSettingsWorld()
    for (const project of world.projects) {
      project.permissions = project.permissions.filter(
        (permission) => permission !== DOCUMENT_UPDATE_PERMISSION,
      )
    }
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettingsTab("Model")

    await within(panel).findByRole("button", { name: "Embedding model: embedding-small" })
    expect(within(panel).queryByRole("button", { name: "Manage models" })).not.toBeInTheDocument()
  })

  it("opens the tab of the documents searched, and comes back from it", async () => {
    renderSettingsWorld()
    const panel = await openSettingsTab("Model")

    await userEvent.click(
      await within(panel).findByRole("button", { name: "Choose the documents searched" }),
    )
    await userEvent.click(
      await within(panel).findByRole("button", { name: "Embedding model: embedding-small" }),
    )

    expect(await within(panel).findByRole("button", { name: "Manage models" })).toBeInTheDocument()
  })
})

describe("the advanced mode of the instructions", () => {
  it("compares the draft with the last saved version", async () => {
    renderSettingsWorld()
    const panel = await openSettingsTab("General")

    await userEvent.click(await within(panel).findByRole("switch", { name: "Advanced mode" }))

    expect(
      await within(panel).findByText(
        "You compare the draft with v1, the last saved version. Your changes go to the draft.",
      ),
    ).toBeInTheDocument()
    // The diff takes the place of the field.
    expect(within(panel).queryByRole("textbox", { name: "Instructions" })).not.toBeInTheDocument()
  })

  it("compares a first draft with the instructions at the start of the edit", async () => {
    const world = buildAgentSettingsWorld()
    for (const [agentId, versions] of Object.entries(world.agentVersions)) {
      world.agentVersions[agentId] = versions.filter((version) => version.isDraft)
    }
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const panel = await openSettingsTab("General")

    await within(panel).findByRole("textbox", { name: "Instructions" })
    await userEvent.click(within(panel).getByRole("switch", { name: "Advanced mode" }))
    expect(
      await within(panel).findByText(
        "Changes are compared with the instructions when you opened the editor.",
      ),
    ).toBeVisible()
  })
})

describe("the Sources tab", () => {
  it("creates a tag from the list of tags, and adds it to the search", async () => {
    const world = renderSettingsWorld()
    const panel = await openSettingsTab("Sources")

    await userEvent.click(
      await within(panel).findByRole("button", {
        name: "Answer source: Search across all documents",
      }),
    )
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Search by document tags" }),
    )
    await userEvent.click(await within(panel).findByRole("button", { name: "Add tag" }))
    await userEvent.type(await screen.findByPlaceholderText("Search tags..."), "Legal")
    await userEvent.click(await screen.findByRole("option", { name: "Add" }))

    expect(await within(panel).findByRole("button", { name: "Remove Legal" })).toBeInTheDocument()
    const legal = required(
      world.documentTags.find((tag) => tag.name === "Legal"),
      "the new tag",
    )
    await waitFor(
      () => expect(world.settingsUpdates.at(-1)).toMatchObject({ tagsToAdd: [legal.id] }),
      AFTER_AUTOSAVE,
    )
  })

  it("saves the tags to search once one is ticked, with those that join", async () => {
    const world = renderSettingsWorld()
    const panel = await openSettingsTab("Sources")
    const pricing = required(world.documentTags[0], "the Pricing tag")

    await userEvent.click(
      await within(panel).findByRole("button", {
        name: "Answer source: Search across all documents",
      }),
    )
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Search by document tags" }),
    )
    expect(
      within(panel).queryByRole("switch", { name: /^Conversation scope/ }),
    ).not.toBeInTheDocument()
    // The tags are added one at a time, from a list with a search.
    await userEvent.click(await within(panel).findByRole("button", { name: "Add tag" }))
    await userEvent.click(await screen.findByRole("option", { name: "Pricing" }))

    expect(await within(panel).findByRole("button", { name: "Remove Pricing" })).toBeInTheDocument()
    expect(
      within(panel).queryByRole("switch", { name: /^Conversation scope/ }),
    ).not.toBeInTheDocument()
    await waitFor(
      () =>
        expect(world.settingsUpdates).toEqual([
          {
            documentsRagMode: "tags",
            documentTagIds: [pricing.id],
            tagsToAdd: [pricing.id],
            tagsToRemove: [],
          },
        ]),
      AFTER_AUTOSAVE,
    )
  })

  it("saves the conversation scope among the agent's tags, and keeps it in step with them", async () => {
    const world = renderSettingsWorld()
    const panel = await openSettingsTab("Sources")
    const pricing = required(world.documentTags[0], "the Pricing tag")
    const support = required(world.documentTags[2], "the Support tag")

    await userEvent.click(
      await within(panel).findByRole("button", {
        name: "Answer source: Search across all documents",
      }),
    )
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Search by document tags" }),
    )
    for (const name of ["Pricing", "Support"]) {
      await userEvent.click(await within(panel).findByRole("button", { name: "Add tag" }))
      await userEvent.click(await screen.findByRole("option", { name }))
    }
    await userEvent.click(within(panel).getByRole("switch", { name: /^Conversation scope/ }))
    expect(await within(panel).findByText("Add one tag at least.")).toBeInTheDocument()

    // The second list of tags is the scope's: it offers the agent's tags alone.
    for (const name of ["Pricing", "Support"]) {
      await userEvent.click(
        within(panel).getAllByRole("button", { name: "Add tag" })[1] as HTMLElement,
      )
      await userEvent.click(await screen.findByRole("option", { name }))
    }
    // An integrator copies the id of a tag from the list under the scope's tags.
    const ids = within(panel).getByRole("list", { name: "Ids of the tags a conversation can pick" })
    expect(within(ids).getByText(pricing.id)).toBeInTheDocument()
    expect(within(ids).getByText(support.id)).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole("button", { name: /^Default: / }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Pricing" }))
    await waitFor(
      () =>
        expect(world.settingsUpdates.at(-1)).toMatchObject({
          documentTagFilter: { tagIds: [pricing.id, support.id], defaultTagId: pricing.id },
        }),
      AFTER_AUTOSAVE,
    )

    // With only one document tag left there is no choice to offer.
    await userEvent.click(
      within(panel).getAllByRole("button", { name: "Remove Pricing" })[0] as HTMLElement,
    )
    expect(
      within(panel).queryByRole("switch", { name: /^Conversation scope/ }),
    ).not.toBeInTheDocument()
    await waitFor(
      () =>
        expect(world.settingsUpdates.at(-1)).toMatchObject({
          documentTagFilter: null,
        }),
      AFTER_AUTOSAVE,
    )
  })

  it("takes away, with the next save, a conversation scope kept by an agent with one tag", async () => {
    // Stored before the scope asked for two tags: its fields no longer show.
    const world = buildDocumentTagFilterSettingsWorld()
    for (const versions of Object.values(world.agentVersions)) {
      for (const version of versions) {
        if (!version.documentTagFilter) continue
        const tagIds = version.documentTagIds.slice(0, 1)
        version.documentTagIds = tagIds
        version.documentTagFilter = { tagIds, defaultTagId: null }
      }
    }
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Helpful Assistant"))
    const panel = await openSettingsTab("Sources")
    expect(
      within(panel).queryByRole("switch", { name: /^Conversation scope/ }),
    ).not.toBeInTheDocument()

    await userEvent.click(within(panel).getByRole("tab", { name: "General" }))
    const instructions = await within(panel).findByRole("textbox", { name: "Instructions" })
    await userEvent.type(instructions, " One.")
    await waitFor(
      () => expect(world.settingsUpdates.at(-1)).toMatchObject({ documentTagFilter: null }),
      AFTER_AUTOSAVE,
    )

    // Its removal is sent once.
    await userEvent.type(instructions, " Two.")
    await waitFor(() => expect(world.settingsUpdates).toHaveLength(2), AFTER_AUTOSAVE)
    expect(world.settingsUpdates.at(-1)).not.toHaveProperty("documentTagFilter")
  })

  it("saves the resource libraries the agent can point to", async () => {
    const world = renderSettingsWorld()
    const panel = await openSettingsTab("Sources")
    const guides = required(world.resourceLibraries[1], "the Product guides library")

    await userEvent.click(await within(panel).findByRole("button", { name: "Add library" }))
    await userEvent.click(await screen.findByRole("option", { name: "Product guides" }))

    await waitFor(
      () => expect(world.settingsUpdates).toEqual([{ resourceLibraryIds: [guides.id] }]),
      AFTER_AUTOSAVE,
    )
  })
})

describe("the form of the fillForm tool, in the Tools tab", () => {
  it("shows the fields of the form in their order, and saves a field the person adds", async () => {
    const world = renderSettingsWorld()
    const panel = await openSettingsTab("Tools")

    const names = within(panel).getAllByRole("textbox", { name: "Field name" })
    expect(names.map((name) => (name as HTMLInputElement).value)).toEqual(["title", "summary"])
    await userEvent.click(within(panel).getByRole("button", { name: "Add field" }))
    // A new field has no name yet, and joins the form once it has one.
    const added = required(
      within(panel).getAllByRole("textbox", { name: "Field name" })[2],
      "the new field",
    )
    await userEvent.type(added, "priority")

    await waitFor(
      () =>
        expect(world.settingsUpdates.at(-1)).toEqual({
          outputJsonSchema: {
            type: "object",
            properties: {
              title: { type: "string", description: "A short title of the request" },
              summary: { type: "string", description: "What the person asks, in one sentence" },
              priority: { type: "string" },
            },
            required: ["title"],
            propertyOrdering: ["title", "summary", "priority"],
          },
        }),
      AFTER_AUTOSAVE,
    )
  })

  it("gives a choice its values and a number its range", async () => {
    const world = renderSettingsWorld()
    const panel = await openSettingsTab("Tools")

    const [titleType] = await within(panel).findAllByRole("button", { name: "Type: Text" })
    await userEvent.click(required(titleType, "the type of the first field"))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Choice" }))
    await userEvent.type(within(panel).getByRole("textbox", { name: "Add choice" }), "Low{Enter}")
    await userEvent.type(within(panel).getByRole("textbox", { name: "Add choice" }), "High{Enter}")
    await userEvent.click(within(panel).getByRole("button", { name: "Type: Text" }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Number" }))
    await userEvent.type(within(panel).getByRole("spinbutton", { name: "Maximum" }), "5")

    await waitFor(
      () =>
        expect(world.settingsUpdates.at(-1)).toEqual({
          outputJsonSchema: {
            type: "object",
            properties: {
              title: {
                type: "string",
                description: "A short title of the request",
                enum: ["Low", "High"],
              },
              summary: {
                type: "number",
                description: "What the person asks, in one sentence",
                maximum: 5,
              },
            },
            required: ["title"],
            propertyOrdering: ["title", "summary"],
          },
        }),
      AFTER_AUTOSAVE,
    )
  })

  it("lets the agent choose the order of its questions", async () => {
    const world = renderSettingsWorld()
    const panel = await openSettingsTab("Tools")

    await userEvent.click(
      await within(panel).findByRole("checkbox", { name: "Ask questions in this order" }),
    )

    await waitFor(
      () =>
        expect(world.settingsUpdates.at(-1)?.outputJsonSchema).not.toHaveProperty(
          "propertyOrdering",
        ),
      AFTER_AUTOSAVE,
    )
    expect(within(panel).queryByRole("button", { name: "Move title down" })).not.toBeInTheDocument()
  })

  it("saves the first of two fields that share a name, and says so", async () => {
    const world = renderSettingsWorld()
    const panel = await openSettingsTab("Tools")

    const [, summary] = within(panel).getAllByRole("textbox", { name: "Field name" })
    await userEvent.clear(required(summary, "the second field"))
    await userEvent.type(required(summary, "the second field"), "title")

    expect(await within(panel).findByRole("alert")).toHaveTextContent("Two fields share a name")
    await waitFor(
      () =>
        expect(
          Object.keys(world.settingsUpdates.at(-1)?.outputJsonSchema?.properties ?? {}),
        ).toEqual(["title"]),
      AFTER_AUTOSAVE,
    )
  })

  it("shows the form as JSON Schema in its second sub-tab", async () => {
    renderSettingsWorld()
    const panel = await openSettingsTab("Tools")

    await userEvent.click(within(panel).getByRole("tab", { name: "Advanced mode" }))

    const json = await within(panel).findByRole("textbox", { name: "JSON Schema" })
    expect((json as HTMLTextAreaElement).value).toContain('"propertyOrdering"')
  })
})

describe("the Output tab of an extraction agent", () => {
  it("saves what a field is for", async () => {
    const world = renderSettingsWorld("Document Reader")
    const panel = await openSettingsTab("Output")

    const [, summary] = within(panel).getAllByRole("textbox", {
      name: "Description",
    })
    await userEvent.type(required(summary, "the second field"), "In two sentences")

    await waitFor(
      () =>
        expect(world.settingsUpdates.at(-1)).toEqual({
          outputJsonSchema: {
            type: "object",
            properties: {
              title: { type: "string", description: "The title of the document" },
              summary: { type: "string", description: "In two sentences" },
            },
            required: ["title"],
          },
        }),
      AFTER_AUTOSAVE,
    )
  })
})

describe("the MCP servers tab", () => {
  it("turns a server on for the agent at once, outside the draft", async () => {
    const world = renderSettingsWorld()
    const panel = await openSettingsTab("MCP Servers")
    const agent = required(world.agents[0], "the agent")

    expect(await within(panel).findByRole("switch", { name: "Ticket tracker" })).toBeChecked()
    await userEvent.click(within(panel).getByRole("switch", { name: "PDF export" }))

    await waitFor(() =>
      expect(within(panel).getByRole("switch", { name: "PDF export" })).toBeChecked(),
    )
    expect(await screen.findByText("MCP server enabled")).toBeInTheDocument()
    expect(
      world.agentVersions[agent.id]?.[0]?.mcpServers.filter((server) => server.enabled),
    ).toHaveLength(2)
    expect(world.settingsUpdates).toEqual([])
  })

  it("offers an extraction agent the project's own servers, without the platform's", async () => {
    renderSettingsWorld("Document Reader")
    const panel = await openSettingsTab("MCP Servers")

    // A server of the platform attaches what it makes to a reply, which an extraction has not.
    expect(await within(panel).findByRole("switch", { name: "Ticket tracker" })).not.toBeChecked()
    expect(within(panel).queryByRole("switch", { name: "PDF export" })).not.toBeInTheDocument()
  })

  it("connects to a server to show its tools, when the person asks", async () => {
    renderSettingsWorld()
    const panel = await openSettingsTab("MCP Servers")

    const [viewTools] = await within(panel).findAllByRole("button", { name: "View tools" })
    // Nothing is known of a server nobody asked about.
    expect(within(panel).queryByText("Connected")).not.toBeInTheDocument()
    await userEvent.click(required(viewTools, "the button of the first server"))

    const dialog = await screen.findByRole("dialog", { name: "Tools of Ticket tracker" })
    expect(await within(dialog).findByText("search_tickets")).toBeInTheDocument()
    expect(within(dialog).getByText("2 tools")).toBeInTheDocument()
    expect(within(dialog).getByText("Connected")).toBeInTheDocument()
  })
})

describe("the Sub-agents tab", () => {
  it("saves the sub-agents when the person saves, and nothing before", async () => {
    const world = renderSettingsWorld()
    const panel = await openSettingsTab("Orchestration")
    const [assistant, writer, advisor] = world.agents

    expect(await within(panel).findByRole("textbox", { name: "Tool name" })).toHaveValue(
      "writing_helper",
    )
    // An extraction agent is an agent of the project too: the API decides which ones it takes.
    await userEvent.click(within(panel).getByRole("button", { name: "Add Plan Advisor" }))
    expect(world.subAgents[assistant?.id ?? ""]).toHaveLength(1)
    await userEvent.click(within(panel).getByRole("button", { name: "Save" }))
    // A save applies in production at once: it asks first.
    const confirmation = await screen.findByRole("alertdialog", {
      name: "Apply these settings now?",
    })
    expect(world.subAgents[assistant?.id ?? ""]).toHaveLength(1)
    await userEvent.click(within(confirmation).getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(world.subAgents[assistant?.id ?? ""]).toEqual([
        {
          childAgentId: writer?.id,
          toolName: "writing_helper",
          description: "Ask it to rewrite a text in a clear style.",
          enabled: true,
          mode: "relay",
        },
        {
          childAgentId: advisor?.id,
          toolName: "ask_plan_advisor",
          description: "Route specialized requests to Plan Advisor.",
          enabled: true,
          mode: "relay",
        },
      ]),
    )
    // Nothing is left to save or to put back.
    await waitFor(() =>
      expect(within(panel).getByRole("button", { name: "Cancel" })).toBeDisabled(),
    )
    expect(within(panel).getAllByRole("textbox", { name: "Tool name" })).toHaveLength(2)
  })

  it("puts the tab back as it was last saved", async () => {
    renderSettingsWorld()
    const panel = await openSettingsTab("Orchestration")

    await userEvent.click(
      await within(panel).findByRole("button", { name: "Remove Writing Helper" }),
    )
    // Removing drops the tool name and the description the person wrote: it asks first.
    const confirmation = await screen.findByRole("alertdialog", {
      name: "Remove Writing Helper from the sub-agents?",
    })
    await userEvent.click(within(confirmation).getByRole("button", { name: "Remove" }))
    expect(
      await within(panel).findByText(
        "This agent answers directly without delegating to another agent.",
      ),
    ).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole("button", { name: "Cancel" }))

    expect(within(panel).getByRole("textbox", { name: "Tool name" })).toHaveValue("writing_helper")
  })
})
