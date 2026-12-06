import { StudioAgentSessionsRoutes } from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import {
  buildExtractionSessionsWorld,
  buildNoSessionWorld,
  buildStudioWorld,
} from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf, routerPathOf, sessionUrlOf } from "@/test/studio-urls"

/** The names of the sidebar's groups, each with the names of its links. */
const historyGroups = () =>
  screen
    .getAllByRole("list")
    .filter((list) => list.getAttribute("data-sidebar") === "menu")
    .map((list) =>
      within(list)
        .queryAllByRole("link")
        .map((link) => link.textContent),
    )
    .filter((links) => links.length > 0)

/**
 * The links of the foot of the sidebar: the agent in the Studio, whose text ends with what it
 * says to screen readers, then the pages about the agent.
 */
const FOOT_LINKS = ["Open in the Studio(opens in a new tab)", "Feedback", "Members"]

describe("the history of an agent", () => {
  it("marks the page as the playground, without the version it runs", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    // The tag on top of the message box names the playground alone: the select of the box
    // names the version.
    const name = await screen.findByText("Playground")
    expect(
      await screen.findByRole("button", {
        name: "Settings version new messages run with: v3 · Draft",
      }),
    ).toBeInTheDocument()
    expect(name.parentElement).toHaveTextContent(/^Playground$/)
  })

  it("lists the person's playground conversations by period, newest first", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(await screen.findByText("Today")).toBeInTheDocument()
    expect(
      ["Today", "Yesterday", "Previous 7 days", "Previous 30 days", "Older"].filter((period) =>
        screen.queryByText(period),
      ),
    ).toEqual(["Today", "Yesterday", "Previous 7 days", "Older"])
    // The link to a new conversation first, then the history, then the agent in the Studio and
    // the pages about it, at the foot of the sidebar: a conversation without a title yet reads as
    // a new one too.
    expect(historyGroups()).toEqual([
      ["New conversation"],
      ["Pricing of the yearly plan", "New conversation"],
      ["Refund after a downgrade"],
      ["Discount for a large team"],
      ["First test of the greeting"],
      FOOT_LINKS,
    ])
  })

  it("puts a conversation picked up again at the top, under the day of its last message", async () => {
    const world = buildStudioWorld()
    const pickedUp = required(
      Object.values(world.conversationSessions)
        .flat()
        .find((session) => session.title === "First test of the greeting"),
      "the oldest conversation",
    )
    // A second after the newest conversation, which the world dates at its own build.
    pickedUp.updatedAt = Date.now() + 1000
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(await screen.findByText("Today")).toBeInTheDocument()
    expect(screen.queryByText("Older")).not.toBeInTheDocument()
    expect(historyGroups()).toEqual([
      ["New conversation"],
      ["First test of the greeting", "Pricing of the yearly plan", "New conversation"],
      ["Refund after a downgrade"],
      ["Discount for a large team"],
      FOOT_LINKS,
    ])
  })

  it("says so before the first session", async () => {
    const world = buildNoSessionWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(await screen.findByText("No playground conversations yet")).toBeInTheDocument()
  })

  it("lists the extractions of an extraction agent, with a mark while one runs or failed", async () => {
    const world = buildExtractionSessionsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const running = await screen.findByRole("link", { name: /contract\.pdf/ })
    expect(within(running).getByRole("img", { name: "In progress" })).toBeInTheDocument()
    const failed = screen.getByRole("link", { name: /scan\.pdf/ })
    expect(within(failed).getByRole("img", { name: "Failed" })).toBeInTheDocument()
    expect(within(screen.getByRole("link", { name: "invoice.pdf" })).queryByRole("img")).toBeNull()
    expect(screen.getByRole("link", { name: "Untitled document" })).toBeInTheDocument()
  })

  it("keeps a failure in the sidebar, with a retry, while the page shows", async () => {
    const world = buildStudioWorld()
    server.use(
      mockRoute(StudioAgentSessionsRoutes.getConversations, () => apiError(503), { once: true }),
      ...worldHandlers(world),
    )
    renderApp(agentUrlOf(world))

    expect(await screen.findByText("The history could not load.")).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "New conversation with Helpful Assistant" }),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Try again" }))

    expect(
      await screen.findByRole("link", { name: "Pricing of the yearly plan" }),
    ).toBeInTheDocument()
  })

  it("opens a conversation, with its messages", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("link", { name: "Refund after a downgrade" }))

    expect(await screen.findByText(/It depends on your plan/)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(
      routerPathOf(sessionUrlOf(world, "Refund after a downgrade")),
    )
    expect(screen.getByText("Hello! Ask me anything about our plans.")).toBeInTheDocument()
  })

  it("opens an extraction on the page of its run", async () => {
    const world = buildExtractionSessionsWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("link", { name: "invoice.pdf" }))

    expect(await screen.findByRole("heading", { name: "invoice.pdf" })).toBeInTheDocument()
    expect(router.state.location.pathname).toMatch(/\/extraction\/runs\//)
  })

  it("finds no session that is not in the person's history", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/as/${crypto.randomUUID()}`)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })

  it("deletes the open session after a confirmation, and goes back to the agent's first page", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(sessionUrlOf(world, "Refund after a downgrade"))

    await userEvent.click(
      await screen.findByRole("button", { name: "Actions on Refund after a downgrade" }),
    )
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
    const dialog = await screen.findByRole("alertdialog", { name: "Delete this conversation?" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(routerPathOf(agentUrlOf(world))),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole("link", { name: "Refund after a downgrade" }),
      ).not.toBeInTheDocument(),
    )
    expect(screen.getByRole("link", { name: "Pricing of the yearly plan" })).toBeInTheDocument()
  })
})
