import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  buildPromptVariablesWorld,
  buildSeveralProjectsWorld,
  buildStudioWorld,
} from "@/test/factories/studio-world.factory"
import { writeMessage } from "@/test/message-box"
import { stubMicrophone } from "@/test/microphone"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { agentUrlOf, sessionUrlOf } from "@/test/studio-urls"

/** The button of the message box's bar that names the version the playground runs. */
const versionButton = () =>
  screen.findByRole(
    "button",
    { name: /^Settings version new messages run with: / },
    // The first page of a spec loads the app's code too: it takes longer than a query's wait.
    { timeout: 3000 },
  )

/** Opens the menu of the versions and picks one by the start of its label. */
async function chooseVersion(label: RegExp) {
  await userEvent.click(await versionButton())
  await userEvent.click(await screen.findByRole("menuitemradio", { name: label }))
}

const messageBox = () => screen.findByRole("textbox", { name: /^Message to/ })

describe("the version the playground runs", () => {
  it("is the draft at first, among the versions of the agent, each named", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const button = await versionButton()
    // The button shows the number; its name says where the version stands.
    expect(button).toHaveTextContent("v3")
    expect(button).toHaveAccessibleName("Settings version new messages run with: v3 · Draft")
    await userEvent.click(button)
    const versions = await screen.findAllByRole("menuitemradio")
    // A version shows the name it was saved with under its label.
    expect(versions.map((version) => version.textContent)).toEqual([
      "v3 · Draft",
      "v2 · in productionSpring release",
      "v1",
    ])
    expect(versions[0]).toHaveAttribute("aria-checked", "true")
  })

  it("starts a conversation on the draft, and lets the API pick the revision of a reply", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    await versionButton()

    await writeMessage(await messageBox(), "Can we pay monthly?", { send: true })

    expect(await screen.findByText(/Here is what I found about/)).toBeInTheDocument()
    expect(world.startedConversations).toEqual([{ agentSettingsRevision: 3 }])
    expect(world.replyRevisions).toEqual([undefined])
  })

  it("starts a conversation and sends its replies on the version the person chose", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await chooseVersion(/^v2/)
    await writeMessage(await messageBox(), "Can we pay monthly?", { send: true })

    expect(await screen.findByText(/Here is what I found about/)).toBeInTheDocument()
    expect(world.startedConversations).toEqual([{ agentSettingsRevision: 2 }])
    expect(world.replyRevisions).toEqual([2])
    // The conversation keeps the choice, in the bar of its message box.
    expect(await versionButton()).toHaveAccessibleName(
      "Settings version new messages run with: v2 · in production",
    )
  })

  it("is the latest one again in a new conversation, whatever the one before ran", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, "Refund after a downgrade"))
    await chooseVersion(/^v2/)

    // The link to a new conversation is the first: a conversation without a title reads the same.
    const [newConversationLink] = screen.getAllByRole("link", { name: "New conversation" })
    if (!newConversationLink) throw new Error("No link to a new conversation")
    await userEvent.click(newConversationLink)

    await waitFor(async () =>
      expect(await versionButton()).toHaveAccessibleName(
        "Settings version new messages run with: v3 · Draft",
      ),
    )
  })

  it("changes in an open conversation, for its next replies", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, "Refund after a downgrade"))

    await chooseVersion(/^v1/)
    await writeMessage(await messageBox(), "And yearly?", { send: true })

    expect(await screen.findByText(/Here is what I found about "And yearly\?"/)).toBeInTheDocument()
    expect(world.replyRevisions).toEqual([1])
  })

  it("drops the choice of a version the agent no longer has, so a reply asks no revision", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { queryClient } = renderApp(sessionUrlOf(world, "Refund after a downgrade"))
    await chooseVersion(/^v1/)

    // Someone deleted the version since: the app reads the agent's versions again.
    for (const agentId of Object.keys(world.agentVersions)) {
      world.agentVersions[agentId] = (world.agentVersions[agentId] ?? []).filter(
        (version) => version.revision !== 1,
      )
    }
    await queryClient.invalidateQueries()
    await waitFor(async () =>
      expect(await versionButton()).toHaveAccessibleName(
        "Settings version new messages run with: v3 · Draft",
      ),
    )
    await writeMessage(await messageBox(), "And yearly?", { send: true })

    expect(await screen.findByText(/Here is what I found about "And yearly\?"/)).toBeInTheDocument()
    // The select shows the draft, and the reply asks no revision: the API runs the draft.
    expect(world.replyRevisions).toEqual([undefined])
  })

  it("is not asked of an agent with a single version, or none the person can read", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Writing Helper"))

    await messageBox()
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /^Settings version/ })).not.toBeInTheDocument(),
    )
  })
})

describe("the voice of the playground's version", () => {
  let removeMicrophone: () => void
  beforeEach(() => {
    removeMicrophone = stubMicrophone()
  })
  afterEach(() => removeMicrophone())

  const microphone = () => screen.queryByRole("button", { name: "Dictate your message" })

  it("follows the version the person chose: the dictation of v2 shows the microphone", async () => {
    const world = buildStudioWorld()
    // The version in production takes a dictation, and the draft takes none.
    for (const version of Object.values(world.agentVersions).flat()) {
      if (version.revision === 2) version.dictationModel = "transcription-small"
    }
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    await versionButton()
    await messageBox()
    expect(microphone()).not.toBeInTheDocument()

    await chooseVersion(/^v2/)
    expect(await screen.findByRole("button", { name: "Dictate your message" })).toBeInTheDocument()

    await chooseVersion(/^v3/)
    await waitFor(() => expect(microphone()).not.toBeInTheDocument())
  })
})

describe("the variables of the playground's version", () => {
  it("are asked before a conversation starts, a default shown in its field", async () => {
    const world = buildPromptVariablesWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(await screen.findByRole("textbox", { name: "customer_name" })).toHaveValue("")
    expect(screen.getByRole("textbox", { name: "plan" })).toHaveAttribute("placeholder", "Pro")
  })

  it("keep the conversation from starting while one has neither a value nor a default", async () => {
    const world = buildPromptVariablesWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    await screen.findByRole("textbox", { name: "customer_name" })

    const box = await messageBox()
    await writeMessage(box, "Can we pay monthly?", { send: true })

    expect(
      await screen.findByText("Give a value to each variable that has no default."),
    ).toBeInTheDocument()
    expect(screen.getByText("This variable has no default: give it a value.")).toBeInTheDocument()
    await waitFor(() => expect(box).toHaveTextContent("Can we pay monthly?"))
    expect(world.startedConversations).toEqual([])
  })

  it("go with the conversation, the blank ones left to their default", async () => {
    const world = buildPromptVariablesWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.type(await screen.findByRole("textbox", { name: "customer_name" }), "Ada")
    await writeMessage(await messageBox(), "Can we pay monthly?", { send: true })

    expect(await screen.findByText(/Here is what I found about/)).toBeInTheDocument()
    expect(world.startedConversations).toEqual([
      { agentSettingsRevision: 2, variables: { customer_name: "Ada" } },
    ])
  })

  it("follow the version: one that declares none asks none", async () => {
    const world = buildPromptVariablesWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    await screen.findByRole("textbox", { name: "customer_name" })

    await chooseVersion(/^v1/)

    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: "customer_name" })).not.toBeInTheDocument(),
    )
  })

  it("are not asked in a project without the feature", async () => {
    const world = buildPromptVariablesWorld()
    for (const project of world.projects) project.featureFlags = []
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await versionButton()
    expect(screen.queryByRole("textbox", { name: "customer_name" })).not.toBeInTheDocument()
  })
})

describe("the version that wrote a reply", () => {
  const replyVersions = () =>
    screen
      .getAllByLabelText(/^Answered with version /)
      .map((badge) => badge.parentElement?.textContent)

  it("shows under each reply of a conversation, without the name it was saved with", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, "Refund after a downgrade"))

    await screen.findByText(/It depends on your plan/)
    // The greeting and the reply, both written by the version in production.
    await waitFor(() => expect(replyVersions()).toEqual(["v2", "v2"]))
  })

  it("shows under a new reply once it is written, with the version the person chose for it", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, "Refund after a downgrade"))
    await screen.findByText(/It depends on your plan/)

    await chooseVersion(/^v1/)
    await writeMessage(await messageBox(), "And yearly?", { send: true })

    await screen.findByText(/Here is what I found about "And yearly\?"/)
    await waitFor(() => expect(replyVersions()).toEqual(["v2", "v2", "v1"]))
  })

  it("names the draft's number on a reply the API wrote with no revision asked", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await writeMessage(await messageBox(), "Can we pay monthly?", { send: true })

    await screen.findByText(/Here is what I found about/)
    await waitFor(() => expect(replyVersions()).toEqual(["v3"]))
  })
})

describe("the document tag filter of the playground's version", () => {
  /** The draft lets each conversation search the documents of one of its tags, with no default. */
  const buildScopeWorld = () => {
    const world = buildPromptVariablesWorld()
    const pricing = { id: crypto.randomUUID(), name: "Pricing" }
    const support = { id: crypto.randomUUID(), name: "Support" }
    world.documentTags = [pricing, support]
    for (const version of Object.values(world.agentVersions).flat()) {
      if (!version.isDraft) continue
      version.instructions = "You answer the customer's questions."
      version.documentsRagMode = "tags"
      version.documentTagIds = [pricing.id, support.id]
      version.documentTagFilter = { tagIds: [pricing.id, support.id], defaultValue: null }
    }
    return world
  }

  it("asks for a tag before the conversation starts, and sends it in the scope's variable", async () => {
    const world = buildScopeWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const scope = await screen.findByRole("combobox", { name: "Knowledge base" })
    await screen.findByRole("option", { name: "Support" })
    const box = await messageBox()
    await writeMessage(box, "Can we pay monthly?", { send: true })

    expect(
      await screen.findByText("Pick the part of the knowledge base this conversation searches."),
    ).toBeInTheDocument()
    expect(world.startedConversations).toEqual([])

    await userEvent.selectOptions(scope, "Support")
    await writeMessage(box, " Thanks.", { send: true })

    expect(await screen.findByText(/Here is what I found about/)).toBeInTheDocument()
    expect(world.startedConversations).toEqual([
      expect.objectContaining({ variables: { document_tag_filter: "Support" } }),
    ])
  })
})
