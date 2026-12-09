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
import { openInSidePanel } from "@/test/side-panel"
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

    await openInSidePanel(/^Memory \(2\)/)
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

  it("opens from the « + » menu of the panel, which the bar's button shows on the settings", async () => {
    const world = buildMemoryWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))
    // The bar has one button for the whole panel: no button of the memory's own.
    await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
    await screen.findByRole("complementary", { name: "Settings" })
    expect(screen.queryByRole("button", { name: /^Memory/ })).not.toBeInTheDocument()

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
    await openInSidePanel(/^Memory \(2\)/)
    await screen.findByRole("tab", { name: "Memory" })

    await userEvent.click(screen.getByRole("link", { name: "Discount for a large team" }))

    // The memory was the conversation's the person left: the settings stay, in front.
    await waitFor(() =>
      expect(screen.queryByRole("tab", { name: "Memory" })).not.toBeInTheDocument(),
    )
    expect(screen.getByRole("tab", { name: "Settings" })).toHaveAttribute("aria-selected", "true")
  })

  it("puts the side panel's button after the More menu, at the end of the bar", async () => {
    const world = buildMemoryWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    const toggle = await screen.findByRole("button", { name: "Show the side panel" })
    const more = screen.getByRole("button", { name: "More" })
    expect(more.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("offers no memory while the agent remembers nothing", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
    await userEvent.click(await screen.findByRole("button", { name: "Open in the panel" }))
    await screen.findByRole("menuitem", { name: "Settings" })
    expect(screen.queryByRole("menuitem", { name: /^Memory/ })).not.toBeInTheDocument()
  })
})
