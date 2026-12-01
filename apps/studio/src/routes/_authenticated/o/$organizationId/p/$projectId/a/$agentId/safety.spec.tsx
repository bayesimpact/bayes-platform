import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildMe } from "@/test/factories/account.factory"
import {
  buildAgentSettingsWorld,
  buildStudioWorld,
  type StudioWorld,
} from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf } from "@/test/studio-urls"

const SESSION_ID = crypto.randomUUID()

/** A conversation someone else had with the agent in the app, which a reviewer opens. */
function addReviewedSession(world: StudioWorld) {
  world.reviewedSessions[SESSION_ID] = {
    sessionId: SESSION_ID,
    kind: "conversation",
    type: "live",
    title: "Question about a refund",
    isSubSession: false,
    isPurged: false,
    createdAt: Date.now() - 60_000,
    messages: [
      {
        id: crypto.randomUUID(),
        role: "user",
        content: "Can I get a refund?",
        toolNames: [],
        createdAt: Date.now() - 60_000,
      },
      {
        id: crypto.randomUUID(),
        role: "assistant",
        content: "Yes, within **30 days**.",
        status: "aborted",
        toolNames: ["lookup_knowledge_base"],
        createdAt: Date.now() - 50_000,
      },
    ],
  }
}

/** Serves a world to a person granted the safety review of its first agent. */
function serveToReviewer(world: StudioWorld) {
  const [agent] = world.agents
  const me = buildMe({ conversationReviewAgentIds: [required(agent, "the agent").id] })
  server.use(...worldHandlers(world, me))
}

describe("the safety review of an agent's sessions", () => {
  it("opens a session by its id, and reads it, with a notice that it is recorded", async () => {
    const world = buildStudioWorld()
    addReviewedSession(world)
    serveToReviewer(world)
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("link", { name: "Safety" }))
    expect(await screen.findByRole("heading", { name: "Safety review" })).toBeInTheDocument()
    expect(
      screen.getByText("Every session you open here is recorded in the activity log."),
    ).toBeInTheDocument()
    expect(
      screen.getByText("Paste a session id or pick one from the list to read it."),
    ).toBeInTheDocument()

    await userEvent.type(screen.getByRole("textbox", { name: "Session id" }), SESSION_ID)
    await userEvent.click(screen.getByRole("button", { name: "Open" }))

    const session = await screen.findByRole("heading", { name: "Question about a refund" })
    const panel = required(session.closest("aside"), "the review panel")
    expect(within(panel).getByText("Live")).toBeInTheDocument()
    expect(within(panel).getByText("Can I get a refund?")).toBeInTheDocument()
    expect(within(panel).getByText("Interrupted")).toBeInTheDocument()
    expect(within(panel).getByText("Tools: lookup_knowledge_base")).toBeInTheDocument()
    expect(world.openedReviews).toEqual([SESSION_ID])
  })

  it("refuses an id that is not one, and says when no session has the id", async () => {
    const world = buildStudioWorld()
    serveToReviewer(world)
    renderApp(`${agentUrlOf(world)}/safety`)

    const field = await screen.findByRole("textbox", { name: "Session id" })
    await userEvent.type(field, "not-an-id")
    await userEvent.click(screen.getByRole("button", { name: "Open" }))
    expect(await screen.findByText("Enter a valid session id.")).toBeInTheDocument()

    await userEvent.clear(field)
    await userEvent.type(field, crypto.randomUUID())
    await userEvent.click(screen.getByRole("button", { name: "Open" }))
    expect(
      await screen.findByText("No session of this agent has this session id."),
    ).toBeInTheDocument()
  })

  it("lists the sessions a category tagged, by page, and opens one", async () => {
    const world = buildAgentSettingsWorld()
    addReviewedSession(world)
    const [pricing] = world.sessionCategories
    const categoryId = required(pricing, "the first category").id
    // Twenty-one sessions: a full page, then one more.
    world.reviewSessionRows[categoryId] = Array.from({ length: 21 }, (_, index) => ({
      sessionId: index === 0 ? SESSION_ID : crypto.randomUUID(),
      kind: "conversation" as const,
      conversationType: "live" as const,
      isSubSession: index === 1,
      createdAt: Date.now() - index * 60_000,
    }))
    serveToReviewer(world)
    renderApp(`${agentUrlOf(world)}/safety`)

    await userEvent.click(await screen.findByRole("tab", { name: "By category" }))
    expect(await screen.findByText("Choose a category to list its sessions.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Category: Choose a category" }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Pricing" }))

    expect(await screen.findByText("Page 1 of 2 · 21 sessions")).toBeInTheDocument()
    expect(screen.getAllByRole("row")).toHaveLength(21)
    expect(screen.getByText("Live · Sub-session")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: `Open the session ${SESSION_ID}` }))
    expect(
      await screen.findByRole("heading", { name: "Question about a refund" }),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Next" }))
    expect(await screen.findByText("Page 2 of 2 · 21 sessions")).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(2))
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled()
  })

  it("says so when a category tagged no session", async () => {
    const world = buildAgentSettingsWorld()
    serveToReviewer(world)
    renderApp(`${agentUrlOf(world)}/safety?tab=%22by-category%22&category=%22uncategorized%22`)

    expect(await screen.findByText("No sessions in this category")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Category: No category" })).toBeInTheDocument()
  })

  it("is not found for a person who was not granted the review of this agent", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/safety`)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Safety" })).not.toBeInTheDocument()
  })
})
