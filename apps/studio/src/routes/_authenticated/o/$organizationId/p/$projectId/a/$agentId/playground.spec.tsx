import { StudioConversationsRoutes } from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import {
  buildExtractionSessionsWorld,
  buildSeveralProjectsWorld,
  buildStudioWorld,
} from "@/test/factories/studio-world.factory"
import { writeMessage } from "@/test/message-box"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute, mockStreamRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { agentUrlOf, routerPathOf, sessionUrlOf } from "@/test/studio-urls"

describe("the playground of a conversation agent", () => {
  it("opens on a new conversation, with the greeting of the agent's draft", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(
      await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()
    expect(screen.getByText("Hello! Ask me anything about our plans.")).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: /^Message to/ })).toBeInTheDocument()
  })

  it("names the playground for an agent with no greeting", async () => {
    const world = buildSeveralProjectsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Writing Helper"))

    expect(
      await screen.findByRole("heading", { name: "Try Writing Helper in the playground" }),
    ).toBeInTheDocument()
  })

  it("starts a conversation with the first message, opens it and shows the reply", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    await writeMessage(
      await screen.findByRole("textbox", { name: /^Message to/ }),
      "Can we pay monthly?",
      { send: true },
    )

    expect(await screen.findByText(/Here is what I found about/)).toBeInTheDocument()
    const [agent] = world.agents
    const [created] = world.conversationSessions[agent?.id ?? ""] ?? []
    expect(router.state.location.pathname).toBe(
      `${routerPathOf(agentUrlOf(world))}/as/${created?.id}`,
    )
    // The greeting stays as the agent's first message, and the history names the conversation.
    expect(screen.getByText("Hello! Ask me anything about our plans.")).toBeInTheDocument()
    expect(await screen.findByRole("link", { name: "Can we pay monthly?" })).toBeInTheDocument()
  })

  it("says so when the conversation cannot start, and keeps the message", async () => {
    const world = buildStudioWorld()
    server.use(
      mockRoute(StudioConversationsRoutes.createOne, () => apiError(500)),
      ...worldHandlers(world),
    )
    const { router } = renderApp(agentUrlOf(world))

    const messageBox = await screen.findByRole("textbox", { name: /^Message to/ })
    await writeMessage(messageBox, "Can we pay monthly?", { send: true })

    expect(
      await screen.findByText("The conversation could not start. Try again."),
    ).toBeInTheDocument()
    await waitFor(() => expect(messageBox).toHaveTextContent("Can we pay monthly?"))
    expect(router.state.location.pathname).toBe(routerPathOf(agentUrlOf(world)))
  })

  it("sends a message in an open conversation, and shows the reply after it", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, "Refund after a downgrade"))

    expect(await screen.findByText(/It depends on your plan/)).toBeInTheDocument()
    await writeMessage(screen.getByRole("textbox", { name: /^Message to/ }), "And yearly?", {
      send: true,
    })

    expect(await screen.findByText(/Here is what I found about "And yearly\?"/)).toBeInTheDocument()
  })

  it("says when an open conversation expired, and leads to a new one", async () => {
    const world = buildStudioWorld()
    server.use(
      mockStreamRoute(StudioConversationsRoutes.streamReplyAtRevision, () =>
        apiError(410, "Session expired"),
      ),
      ...worldHandlers(world),
    )
    renderApp(sessionUrlOf(world, "Refund after a downgrade"))

    await writeMessage(await screen.findByRole("textbox", { name: /^Message to/ }), "Hello", {
      send: true,
    })

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This conversation has expired and its messages were erased.",
    )
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument()
    await userEvent.click(
      within(screen.getByRole("main")).getByRole("link", { name: "New conversation" }),
    )
    expect(
      await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()
  })

  it("offers to jump to a message once the person sent two", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, "Refund after a downgrade"))

    await screen.findByText(/It depends on your plan/)
    expect(screen.queryByRole("button", { name: "Jump to a message" })).not.toBeInTheDocument()
    await writeMessage(screen.getByRole("textbox", { name: /^Message to/ }), "And yearly?", {
      send: true,
    })
    await screen.findByText(/Here is what I found about "And yearly\?"/)

    await userEvent.click(await screen.findByRole("button", { name: "Jump to a message" }))
    const list = await screen.findByRole("listbox")
    expect(within(list).getAllByRole("option")).toHaveLength(2)
    expect(within(list).getByRole("option", { name: "And yearly?" })).toBeInTheDocument()
  })

  it("goes back to a new conversation from the sidebar", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(sessionUrlOf(world, "Refund after a downgrade"))

    await screen.findByText(/It depends on your plan/)
    const [newConversation] = screen.getAllByRole("link", { name: "New conversation" })
    if (!newConversation) throw new Error("The sidebar has a link to a new conversation")
    await userEvent.click(newConversation)

    expect(
      await screen.findByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf(agentUrlOf(world)))
  })
})

describe("the first page of an extraction agent", () => {
  it("opens on a new extraction, which the sidebar links to", async () => {
    const world = buildExtractionSessionsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    expect(
      await screen.findByRole("heading", { name: "What should Document Reader read?" }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`${routerPathOf(agentUrlOf(world))}/extraction`)
    expect(screen.getByRole("link", { name: "New extraction" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "New conversation" })).not.toBeInTheDocument()
    // The agent's settings open beside its playground, as a conversation agent's do.
    expect(screen.getByRole("button", { name: "Show the side panel" })).toBeInTheDocument()
  })
})
