import { DeskAgentSessionsRoutes, DeskConversationsRoutes } from "@bayes-platform/desk-contracts"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { agentUrlOf, projectUrlOf, routerPathOf } from "@/test/desk-urls"
import {
  buildDocumentTagFilterWorld,
  buildEmptyHistoryWorld,
  buildExtractionAgentWorld,
  buildGreetingWorld,
  buildReadOnlyAgentWorld,
  buildSeveralProjectsWorld,
} from "@/test/factories/desk-world.factory"
import { hiddenFileInput } from "@/test/file-input"
import { writeMessage } from "@/test/message-box"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"

describe("an agent's pages", () => {
  it("open a new extraction for an extraction agent, with its documents and CSV files", async () => {
    const world = buildExtractionAgentWorld()
    server.use(...worldHandlers(world))
    const agentUrl = agentUrlOf(world)
    const { router } = renderApp(agentUrl)

    expect(
      await screen.findByRole("heading", { name: "What should Document Reader read?" }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`${routerPathOf(agentUrl)}/extraction`)
    expect(await screen.findByRole("link", { name: "quarterly-report.pdf" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "meeting-notes.md In progress" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "scanned-manual.pdf Failed" })).toBeInTheDocument()
    // A CSV run takes the name of its file.
    expect(screen.getByRole("link", { name: "articles.csv" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "New extraction" })).toBeInTheDocument()
  })

  it("say so before the first conversation", async () => {
    const world = buildEmptyHistoryWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(await screen.findByText("No conversations yet")).toBeInTheDocument()
  })

  it("keep a history that could not load in the sidebar, with a retry", async () => {
    const world = buildEmptyHistoryWorld()
    server.use(
      mockRoute(DeskAgentSessionsRoutes.getConversations, () => apiError(503), { once: true }),
      ...worldHandlers(world),
    )
    renderApp(agentUrlOf(world))

    expect(await screen.findByText("The history could not load.")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "How can I help you today?" })).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByText("No conversations yet")).toBeInTheDocument()
  })

  it("greet a new conversation with the agent's greeting, kept as its first message", async () => {
    const world = buildGreetingWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    expect(
      await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Ask me about the plans, their prices or support/)).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "How can I help you today?" }),
    ).not.toBeInTheDocument()

    const messageBox = screen.getByRole("textbox", { name: "Message to Helpful Assistant" })
    await writeMessage(messageBox, "Which plan suits a team of five?", { send: true })

    expect(
      await screen.findByText(/Here is what I found about "Which plan suits a team of five\?"/),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toMatch(/\/as\/[0-9a-f-]+$/)
    expect(screen.getByText(/Ask me about the plans, their prices or support/)).toBeInTheDocument()
  })

  it("ask which documents a new conversation searches, for an agent with a document tag filter", async () => {
    const world = buildDocumentTagFilterWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    const scope = await screen.findByRole("button", { name: /^Knowledge base/ })
    const messageBox = screen.getByRole("textbox", { name: "Message to Helpful Assistant" })
    await writeMessage(messageBox, "Which plan suits a team of five?", { send: true })

    expect(
      await screen.findByText("Pick the part of the knowledge base this conversation searches."),
    ).toBeInTheDocument()
    expect(messageBox.textContent).toBe("Which plan suits a team of five?")
    expect(router.state.location.pathname).toBe(routerPathOf(agentUrlOf(world)))

    await userEvent.click(scope)
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Pricing" }))
    await writeMessage(messageBox, " Thanks.", { send: true })

    await waitFor(() => expect(router.state.location.pathname).toMatch(/\/as\/[0-9a-f-]+$/))
    // The conversation starts with the id of the tag: its name can change.
    const [assistant] = world.agents
    const pricing = assistant?.documentTagFilter?.options.find((tag) => tag.name === "Pricing")
    expect(pricing).toBeDefined()
    expect(Object.values(world.conversationDocumentTagFilters)).toEqual([pricing?.id])
  })

  it("start a conversation on the agent's default when the person picks no document tag", async () => {
    const world = buildDocumentTagFilterWorld()
    const [assistant] = world.agents
    const support = assistant?.documentTagFilter?.options.find((tag) => tag.name === "Support")
    if (assistant?.documentTagFilter && support)
      assistant.documentTagFilter.defaultTagId = support.id
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    expect(
      await screen.findByRole("button", { name: "Knowledge base Support Default" }),
    ).toBeInTheDocument()
    const messageBox = screen.getByRole("textbox", { name: "Message to Helpful Assistant" })
    await writeMessage(messageBox, "Which plan suits a team of five?", { send: true })

    await waitFor(() => expect(router.state.location.pathname).toMatch(/\/as\/[0-9a-f-]+$/))
    expect(Object.values(world.conversationDocumentTagFilters)).toEqual([undefined])
  })

  it("tell apart two document tags that share a name", async () => {
    const world = buildDocumentTagFilterWorld()
    const [assistant] = world.agents
    const second = { id: crypto.randomUUID(), name: "Pricing" }
    assistant?.documentTagFilter?.options.push(second)
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    const scope = await screen.findByRole("button", { name: /^Knowledge base/ })
    await userEvent.click(scope)
    const choices = await screen.findAllByRole("menuitemradio", { name: "Pricing" })
    expect(choices).toHaveLength(2)
    await userEvent.click(required(choices[1], "the second Pricing tag"))
    const messageBox = screen.getByRole("textbox", { name: "Message to Helpful Assistant" })
    await writeMessage(messageBox, "Which plan suits a team of five?", { send: true })

    await waitFor(() => expect(router.state.location.pathname).toMatch(/\/as\/[0-9a-f-]+$/))
    expect(Object.values(world.conversationDocumentTagFilters)).toEqual([second.id])
  })

  it("ask for a pick that no tag can give, for an agent whose filter has no tag left", async () => {
    const world = buildDocumentTagFilterWorld()
    const [assistant] = world.agents
    if (assistant) assistant.documentTagFilter = { options: [], defaultTagId: null }
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    await screen.findByRole("button", { name: /^Knowledge base/ })
    const messageBox = screen.getByRole("textbox", { name: "Message to Helpful Assistant" })
    await writeMessage(messageBox, "Which plan suits a team of five?", { send: true })

    expect(
      await screen.findByText("Pick the part of the knowledge base this conversation searches."),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf(agentUrlOf(world)))
  })

  it("keep the first message and its file when the conversation could not start", async () => {
    const world = buildEmptyHistoryWorld()
    server.use(
      mockRoute(DeskConversationsRoutes.createOne, () => apiError(503), { once: true }),
      ...worldHandlers(world),
    )
    const { router } = renderApp(agentUrlOf(world))

    const messageBox = await screen.findByRole("textbox", { name: "Message to Helpful Assistant" })
    await userEvent.upload(
      hiddenFileInput(),
      new File(["%PDF-1.7"], "invoice.pdf", { type: "application/pdf" }),
    )
    await writeMessage(messageBox, "Read this invoice", { send: true })

    expect(
      await screen.findByText("The conversation could not start. Try again."),
    ).toBeInTheDocument()
    expect(messageBox.textContent).toBe("Read this invoice")
    expect(screen.getByRole("button", { name: "Remove invoice.pdf" })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf(agentUrlOf(world)))
  })

  it("are not found for an agent the person cannot use", async () => {
    const world = buildEmptyHistoryWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Billing Assistant"))

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })

  it("are not found for an agent the person may read but not open a session with", async () => {
    const world = buildReadOnlyAgentWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Writing Helper"))

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })

  it("open a project's URL on its first agent", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(projectUrlOf(world, "Pricing"))

    expect(
      await screen.findByRole("button", {
        name: "Switch agent, current agent: Pricing Assistant",
      }),
    ).toBeInTheDocument()
  })
})
