import { TOOL_NAMES } from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildConversationMessage, buildToolCall } from "@/test/factories/agent-sessions.factory"
import { buildMemory } from "@/test/factories/memories.factory"
import { buildStudioWorld, type StudioWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { sessionUrlOf } from "@/test/studio-urls"

const CONVERSATION = "Refund after a downgrade"

/**
 * The main world, whose agent remembers one fact about the person and proposes another, both
 * from the last reply of a conversation.
 */
function buildMemoryWorld(): StudioWorld {
  const world = buildStudioWorld()
  const [agent] = world.agents
  const agentId = required(agent, "the agent").id
  const saved = buildMemory({ content: "Works in a team of five", status: "saved" })
  const proposed = buildMemory({ content: "Prefers short answers", status: "pending" })
  world.memories[agentId] = [saved, proposed]
  const session = required(
    (world.conversationSessions[agentId] ?? []).find(
      (candidate) => candidate.title === CONVERSATION,
    ),
    "the conversation",
  )
  const messages = world.messages[session.id] ?? []
  const reply = required(messages.at(-1), "the last reply")
  const facts = [saved, proposed].map(({ id, content }) => ({ id, content }))
  messages[messages.length - 1] = buildConversationMessage({
    ...reply,
    toolCalls: [
      ...(reply.toolCalls ?? []),
      buildToolCall({ name: TOOL_NAMES.saveMemory, result: { memories: facts } }),
    ],
  })
  return world
}

describe("the memory of an agent, in its playground", () => {
  it("asks before the agent remembers a fact, which the person can reword", async () => {
    const world = buildMemoryWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    expect(await screen.findByText("Works in a team of five")).toBeInTheDocument()
    expect(screen.getByText("The agent remembers")).toBeInTheDocument()
    expect(screen.getByText("Should the agent remember this?")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Reword" }))
    const fact = screen.getByRole("textbox", { name: "The fact to remember" })
    await userEvent.clear(fact)
    await userEvent.type(fact, "Likes short answers")
    await userEvent.click(screen.getByRole("button", { name: "Remember" }))

    expect(await screen.findByText("Likes short answers")).toBeInTheDocument()
    expect(screen.queryByText("Should the agent remember this?")).not.toBeInTheDocument()
  })

  it("forgets what the agent remembers, one fact or all of them", async () => {
    const world = buildMemoryWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    await userEvent.click(await screen.findByRole("button", { name: "Memory (2)" }))
    const panel = await screen.findByRole("complementary", { name: "Memory" })
    await userEvent.click(
      within(panel).getByRole("button", { name: 'Forget "Works in a team of five"' }),
    )
    await waitFor(() =>
      expect(within(panel).queryByText("Works in a team of five")).not.toBeInTheDocument(),
    )

    await userEvent.click(within(panel).getByRole("button", { name: "Forget everything" }))
    const confirmation = await screen.findByRole("alertdialog")
    await userEvent.click(within(confirmation).getByRole("button", { name: "Forget everything" }))

    expect(await screen.findByText("The agent forgot everything about you.")).toBeInTheDocument()
    expect(Object.values(world.memories).flat()).toEqual([])
  })

  it("open from the « + » menu once the panel shows the settings", async () => {
    const world = buildMemoryWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))
    await screen.findByRole("button", { name: "Memory (2)" })
    await userEvent.click(screen.getByRole("button", { name: "Settings" }))
    await screen.findByRole("complementary", { name: "Settings" })
    // What the panel shows is a tab: the bar no longer shows the memory's button.
    expect(screen.queryByRole("button", { name: "Memory (2)" })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Open in the panel" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: /^Memory \(2\)/ }))

    // The memory comes in front, with the focus: the settings stay open behind it.
    const memoryTab = await screen.findByRole("tab", { name: "Memory" })
    expect(memoryTab).toHaveAttribute("aria-selected", "true")
    await waitFor(() => expect(memoryTab).toHaveFocus())
    expect(screen.getByRole("tab", { name: "Settings" })).toHaveAttribute("aria-selected", "false")

    // Once open, the menu offers it no more.
    await userEvent.click(screen.getByRole("button", { name: "Open in the panel" }))
    expect(await screen.findByRole("menuitem", { name: /^Memory \(2\)/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
  })

  it("closes the memory's tab when the person opens another conversation", async () => {
    const world = buildMemoryWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))
    await userEvent.click(await screen.findByRole("button", { name: "Memory (2)" }))
    await screen.findByRole("complementary", { name: "Memory" })

    await userEvent.click(screen.getByRole("link", { name: "Discount for a large team" }))

    // The memory was the conversation's the person left: the panel had no other tab.
    await waitFor(() => expect(screen.queryByRole("complementary")).not.toBeInTheDocument())
    expect(await screen.findByRole("button", { name: "Memory (2)" })).toHaveAttribute(
      "aria-pressed",
      "false",
    )
  })

  it("joins the memory and the settings in one group, after the More menu", async () => {
    const world = buildMemoryWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    const memory = await screen.findByRole("button", { name: /^Memory \(\d+\)$/ })
    const group = required(memory.closest('[role="group"]'), "the group of the panel's buttons")
    expect(within(group as HTMLElement).getByRole("button", { name: "Settings" })).toBeVisible()
    const more = screen.getByRole("button", { name: "More" })
    expect(group.contains(more)).toBe(false)
    expect(more.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("shows no memory button while the agent remembers nothing", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    await screen.findByRole("button", { name: /Settings/ })
    expect(screen.queryByRole("button", { name: /^Memory/ })).not.toBeInTheDocument()
  })
})
