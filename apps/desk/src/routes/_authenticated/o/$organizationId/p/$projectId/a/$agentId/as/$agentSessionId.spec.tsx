import {
  barMenuItems,
  closeSidePanel,
  openInSidePanel,
  tabTitles,
} from "@bayes-platform/app-ui/testing/side-panel"
import { DeskConversationsRoutes, TOOL_NAMES } from "@bayes-platform/desk-contracts"
import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { agentOf, agentUrlOf, conversationOf, conversationUrlOf } from "@/test/desk-urls"
import { buildConversationMessage } from "@/test/factories/agent-sessions.factory"
import {
  buildDeskWorld,
  buildFollowUpQuestionsWorld,
  buildQuotedMessageWorld,
  type DeskWorld,
} from "@/test/factories/desk-world.factory"
import { buildMemory } from "@/test/factories/memories.factory"
import { hiddenFileInput } from "@/test/file-input"
import { writeMessage } from "@/test/message-box"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute, mockStreamRoute, openMockStream } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"

/** The main world, served by the mocked API, which the test reads back. */
function serveDeskWorld(): DeskWorld {
  const world = buildDeskWorld()
  server.use(...worldHandlers(world))
  return world
}

/** The messages of the latest conversation of the world, as the API keeps them. */
const savedMessagesOf = (world: DeskWorld) => world.messages[conversationOf(world).id] ?? []

/** The values of a list of terms, such as a form's fields, by term. */
function definitionsIn(container: HTMLElement): Record<string, string | undefined> {
  const terms = within(container).getAllByRole("term")
  const definitions = within(container).getAllByRole("definition")
  return Object.fromEntries(
    terms.map((term, index) => [term.textContent, definitions[index]?.textContent]),
  )
}

describe("a conversation", () => {
  it("shows its messages, without the tool results, and the steps of each reply", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    expect(await screen.findByText(/Here is a short comparison/)).toBeInTheDocument()
    expect(screen.getByText("Hello! How can I help you today?")).toBeInTheDocument()
    expect(screen.getByText("Used tools")).toBeInTheDocument()
  })

  it("is named in the bar above it, in place of the agent", async () => {
    const world = serveDeskWorld()
    const title = required(conversationOf(world).title, "the conversation's title")
    renderApp(conversationUrlOf(world))

    await screen.findByText(/Here is a short comparison/)
    // The sidebar's link, the person's first message, and the bar above the conversation.
    expect(screen.getAllByText(title)).toHaveLength(3)
    // The agent stays named by the switcher only.
    expect(screen.getAllByText("Helpful Assistant")).toHaveLength(1)
  })

  it("offers to try again when it could not load, and loads it", async () => {
    const world = serveDeskWorld()
    server.use(mockRoute(DeskConversationsRoutes.getMessages, () => apiError(503), { once: true }))
    renderApp(conversationUrlOf(world))

    expect(await screen.findByText("This page could not load")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))

    expect(await screen.findByText(/Here is a short comparison/)).toBeInTheDocument()
  })

  it("shows the resources a reply points to and the sources it relied on", async () => {
    const world = serveDeskWorld()
    const tab = { opener: null, location: { href: "" }, close: vi.fn() }
    // Safe: the Desk only sets the new tab's `opener` and `location.href`, or closes it, which
    // this stand-in for a browser tab has.
    const open = vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window)
    renderApp(conversationUrlOf(world))

    expect(await screen.findByRole("link", { name: /Plan comparison/ })).toHaveAttribute(
      "href",
      "https://example.org/plans",
    )
    await userEvent.click(screen.getByRole("button", { name: "Used 2 sources" }))
    expect(await screen.findByText("The Pro plan covers unlimited teams…")).toBeInTheDocument()
    expect(screen.getByText("Support answers by email…")).toBeInTheDocument()

    // The shared document opens; the crawled page has no file to open.
    await userEvent.click(await screen.findByRole("button", { name: "Open Pricing guide.pdf" }))
    expect(open).toHaveBeenCalledWith("", "_blank")
    await waitFor(() => expect(tab.location.href).toBe("https://example.org/pricing-guide.pdf"))
    expect(screen.queryByRole("button", { name: "Open Help center" })).not.toBeInTheDocument()
  })

  it("opens a resource a reply points to beside the conversation: a video plays, a page shows", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    await userEvent.click(await screen.findByRole("link", { name: /Product tour/ }))
    const video = await screen.findByRole("complementary", { name: "Product tour" })
    expect(within(video).getByTitle("Product tour")).toHaveAttribute(
      "src",
      "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?autoplay=1&rel=0",
    )
    expect(within(video).getByRole("link", { name: /Open on YouTube/ })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    )

    // Another resource opens in a tab of its own, in front, beside the video's.
    await userEvent.click(screen.getByRole("link", { name: /Plan comparison/ }))
    const page = await screen.findByRole("complementary", { name: "Plan comparison" })
    expect(within(page).getByTitle("Plan comparison")).toHaveAttribute(
      "src",
      "https://example.org/plans",
    )
    expect(within(page).getByRole("link", { name: /Open in a new tab/ })).toHaveAttribute(
      "href",
      "https://example.org/plans",
    )
    expect(tabTitles()).toEqual(["Product tour", "Plan comparison"])
    await closeSidePanel()
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
  })

  it("hides the sources when the project does not show them", async () => {
    const world = serveDeskWorld()
    for (const project of world.projects) project.featureFlags = []
    renderApp(conversationUrlOf(world))

    expect(await screen.findByRole("link", { name: /Plan comparison/ })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Used \d+ sources?/ })).not.toBeInTheDocument()
  })

  it("streams the reply to a message, then lets the person write again", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    const messageBox = await screen.findByRole("textbox", { name: "Message to Helpful Assistant" })
    await writeMessage(messageBox, "Which plan suits a team of five?", { send: true })

    expect(
      await screen.findByText(/Here is what I found about "Which plan suits a team of five\?"/),
    ).toBeInTheDocument()
    expect(screen.getByText("Which plan suits a team of five?")).toBeInTheDocument()
    expect(messageBox.textContent).toBe("")
    // The greeting, the first reply and the new one.
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "Copy the reply" })).toHaveLength(3),
    )
  })

  it("sends a question the last reply suggests with one click, which hides the questions", async () => {
    const world = buildFollowUpQuestionsWorld({
      questions: ["What does renew mean?", "How do I cancel my plan?"],
    })
    server.use(...worldHandlers(world))
    renderApp(conversationUrlOf(world))

    const questions = await screen.findByRole("list", { name: "Suggested questions" })
    expect(within(questions).getAllByRole("button")).toHaveLength(2)
    await userEvent.click(within(questions).getByRole("button", { name: "What does renew mean?" }))

    // The buttons go away: the focus waits in the message box.
    expect(screen.getByRole("textbox", { name: "Message to Helpful Assistant" })).toHaveFocus()
    expect(
      await screen.findByText(/Here is what I found about "What does renew mean\?"/),
    ).toBeInTheDocument()
    expect(savedMessagesOf(world).map((message) => message.content)).toContain(
      "What does renew mean?",
    )
    expect(screen.queryByRole("list", { name: "Suggested questions" })).not.toBeInTheDocument()
  })

  it("shows the questions of the last reply only", async () => {
    const world = buildFollowUpQuestionsWorld({
      questions: ["What does renew mean?"],
      answered: true,
    })
    server.use(...worldHandlers(world))
    renderApp(conversationUrlOf(world))

    expect(
      await screen.findByText("The Pro plan renews on the same day each month."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("list", { name: "Suggested questions" })).not.toBeInTheDocument()
  })

  it("sends the message in the body of the stream, never in its URL", async () => {
    // A message in the URL can exceed a proxy's limit and is copied to every access log.
    const world = serveDeskWorld()
    const sent: { search: string; content: string }[] = []
    const replyId = crypto.randomUUID()
    server.use(
      mockStreamRoute(
        DeskConversationsRoutes.streamReply,
        ({ request, payload }) => {
          sent.push({ search: new URL(request.url).search, content: payload.content })
          return [
            { event: { type: "start", messageId: replyId } },
            { event: { type: "end", messageId: replyId, fullContent: "Noted." } },
          ]
        },
        { once: true },
      ),
    )
    renderApp(conversationUrlOf(world))

    await writeMessage(
      await screen.findByRole("textbox", { name: "Message to Helpful Assistant" }),
      "A private message",
      { send: true },
    )

    await waitFor(() => expect(sent).toEqual([{ search: "", content: "A private message" }]))
  })

  it("shows the code the person wrote between backticks as chips", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    const messageBox = await screen.findByRole("textbox", { name: "Message to Helpful Assistant" })
    await writeMessage(messageBox, "`the Pro plan` is it per seat?", { send: true })

    const chip = await screen.findByText("the Pro plan", { selector: "code" })
    expect(chip.parentElement).toHaveTextContent("the Pro plan is it per seat?")
  })

  it("jumps from a passage a message quoted to where it stands in the reply", async () => {
    const world = buildQuotedMessageWorld()
    server.use(...worldHandlers(world))
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView")
    renderApp(conversationUrlOf(world))

    // The passages stand in bold text and in inline code of the reply.
    await userEvent.click(
      await screen.findByRole("button", { name: "Show in the reply: two plans" }),
    )
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "center" }))
    expect(scrollIntoView.mock.contexts.at(-1)).toHaveTextContent("two plans")
    expect(screen.getByRole("button", { name: "Show in the reply: webhooks" })).toBeVisible()
    scrollIntoView.mockRestore()
  })

  it("jumps to the occurrence of a passage the message names, not to an earlier one", async () => {
    const world = buildDeskWorld()
    const messages = world.messages[conversationOf(world).id] ?? []
    const reply = buildConversationMessage({
      content: "Nothing changed yet.\n\nThe change comes next week.",
    })
    messages.push(
      reply,
      buildConversationMessage({
        role: "user",
        content: `<quote reply="${reply.id}" occurrence="2">change</quote> which one?`,
      }),
    )
    server.use(...worldHandlers(world))
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView")
    renderApp(conversationUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "Show in the reply: change" }))
    expect(scrollIntoView.mock.contexts.at(-1)).toHaveTextContent("The change comes next week.")
    scrollIntoView.mockRestore()
  })

  it("sends the tasks the person ticked with their next message, which hides them", async () => {
    const world = buildDeskWorld()
    const reply = buildConversationMessage({
      content: "- [ ] Freeze the scope\n- [x] Set the price",
    })
    world.messages[conversationOf(world).id]?.push(reply)
    server.use(...worldHandlers(world))
    renderApp(conversationUrlOf(world))

    const task = await screen.findByRole("checkbox", { name: "Freeze the scope" })
    await userEvent.click(task)
    expect(task).toBeChecked()
    expect(screen.getByRole("button", { name: "Send with 1 changed task" })).toHaveTextContent("1")
    const messageBox = screen.getByRole("textbox", { name: "Message to Helpful Assistant" })
    await writeMessage(messageBox, "Done", { send: true })

    await waitFor(() =>
      expect(savedMessagesOf(world)).toContainEqual(
        expect.objectContaining({
          role: "user",
          content: `Done\n<checked reply="${reply.id}" item="1">Freeze the scope</checked>`,
        }),
      ),
    )
    expect(screen.getByRole("checkbox", { name: "Freeze the scope" })).toBeChecked()
    expect(screen.queryByText(/<checked/)).toBeNull()
  })

  it("sends changed tasks alone, which the person's message lists", async () => {
    const world = buildDeskWorld()
    const reply = buildConversationMessage({
      content: "- [ ] Freeze the scope\n- [x] Set the price",
    })
    world.messages[conversationOf(world).id]?.push(reply)
    server.use(...worldHandlers(world))
    renderApp(conversationUrlOf(world))

    await userEvent.click(await screen.findByRole("checkbox", { name: "Set the price" }))
    await userEvent.click(screen.getByRole("button", { name: "Send with 1 changed task" }))

    await waitFor(() =>
      expect(savedMessagesOf(world)).toContainEqual(
        expect.objectContaining({
          role: "user",
          content: `<unchecked reply="${reply.id}" item="2">Set the price</unchecked>`,
        }),
      ),
    )
    expect(await screen.findByRole("listitem", { name: "Unticked: Set the price" })).toBeVisible()
  })

  it("shows each task as the person's messages last left it", async () => {
    const world = buildDeskWorld()
    const reply = buildConversationMessage({
      content: "- [ ] Freeze the scope\n- [x] Set the price",
    })
    world.messages[conversationOf(world).id]?.push(
      reply,
      buildConversationMessage({
        role: "user",
        content: `Thanks\n<unchecked reply="${reply.id}" item="2">Set the price</unchecked>`,
      }),
    )
    server.use(...worldHandlers(world))
    renderApp(conversationUrlOf(world))

    expect(await screen.findByRole("checkbox", { name: "Set the price" })).not.toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Freeze the scope" })).not.toBeChecked()
    expect(screen.getByText("Thanks")).toBeVisible()
  })

  it("keeps as a plain chip code the person wrote, though a reply holds the same text", async () => {
    const world = buildQuotedMessageWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationUrlOf(world))

    const messageBox = await screen.findByRole("textbox", { name: "Message to Helpful Assistant" })
    await writeMessage(messageBox, "`two plans` which one is cheaper?", { send: true })

    await screen.findByText("which one is cheaper?", { exact: false })
    expect(
      await screen.findByRole("button", { name: "Show in the reply: two plans" }),
    ).toBeVisible()
    expect(screen.getAllByRole("button", { name: "Show in the reply: two plans" })).toHaveLength(1)
  })

  it("keeps showing a new message in place once the server saved it", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    const messageBox = await screen.findByRole("textbox", { name: "Message to Helpful Assistant" })
    await writeMessage(messageBox, "Which plan suits a team of five?", { send: true })
    // The scroller would read a new element as a new message to scroll to: the sent one keeps its.
    const sentMessage = screen.getByText("Which plan suits a team of five?")

    // A saved reply can be reported: the greeting, the first reply, and now the new one.
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "Report a problem" })).toHaveLength(3),
    )
    expect(screen.getByText("Which plan suits a team of five?")).toBe(sentMessage)
  })

  it("starts with the first message written on the agent's page", async () => {
    const world = serveDeskWorld()
    const { router } = renderApp(agentUrlOf(world))

    await writeMessage(
      await screen.findByRole("textbox", { name: "Message to Helpful Assistant" }),
      "Summarize our refund policy",
      { send: true },
    )

    expect(
      await screen.findByText(/Here is what I found about "Summarize our refund policy"/),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toMatch(/\/as\/[0-9a-f-]+$/)
    expect(
      await screen.findByRole("link", { name: "Summarize our refund policy" }),
    ).toBeInTheDocument()
  })

  it("shows the server's reason when the agent fails, and sends the message again", async () => {
    const world = serveDeskWorld()
    server.use(
      mockStreamRoute(
        DeskConversationsRoutes.streamReply,
        () => [{ thrownError: "The model is overloaded" }],
        { once: true },
      ),
    )
    renderApp(conversationUrlOf(world))

    await writeMessage(
      await screen.findByRole("textbox", { name: "Message to Helpful Assistant" }),
      "Hello",
      { send: true },
    )

    const alert = await screen.findByRole("alert")
    expect(within(alert).getByText("The model is overloaded")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Retry" }))

    expect(await screen.findByText(/Here is what I found about "Hello"/)).toBeInTheDocument()
  })

  it("fails a reply whose stream closes before it ends", async () => {
    const world = serveDeskWorld()
    server.use(
      mockStreamRoute(
        DeskConversationsRoutes.streamReply,
        () => [{ event: { type: "start", messageId: crypto.randomUUID() } }],
        { once: true },
      ),
    )
    renderApp(conversationUrlOf(world))

    await writeMessage(
      await screen.findByRole("textbox", { name: "Message to Helpful Assistant" }),
      "Hello",
      { send: true },
    )

    expect(await screen.findByText("The reply stopped before it finished.")).toBeInTheDocument()
  })

  it("says when it expired, and leads to a new one instead of trying again", async () => {
    const world = serveDeskWorld()
    server.use(
      mockStreamRoute(DeskConversationsRoutes.streamReply, () => apiError(410, "Session expired")),
    )
    const { router } = renderApp(conversationUrlOf(world))

    await writeMessage(
      await screen.findByRole("textbox", { name: "Message to Helpful Assistant" }),
      "Hello",
      { send: true },
    )

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("This conversation has expired and its messages were erased.")
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument()
    await userEvent.click(
      within(screen.getByRole("main")).getByRole("link", { name: "New conversation" }),
    )
    expect(
      await screen.findByRole("heading", { name: "How can I help you today?" }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).not.toContain("/as/")
  })

  it("is deleted from the history after a confirmation, and leaves for a new one", async () => {
    const world = serveDeskWorld()
    const { router } = renderApp(conversationUrlOf(world))

    await userEvent.click(
      await screen.findByRole("button", { name: "Actions on Compare the plans" }),
    )
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

    expect(
      await screen.findByRole("heading", { name: "How can I help you today?" }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).not.toContain("/as/")
    expect(screen.queryByRole("link", { name: "Compare the plans" })).not.toBeInTheDocument()
  })

  it("is deleted from the menu of its page, named in the confirmation", async () => {
    const world = serveDeskWorld()
    const { router } = renderApp(conversationUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "More actions" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
    const dialog = await screen.findByRole("alertdialog")
    expect(within(dialog).getByText(/"Compare the plans" and its messages/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

    expect(
      await screen.findByRole("heading", { name: "How can I help you today?" }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).not.toContain("/as/")
  })

  it("sends a file with a message, and opens it afterwards", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    await screen.findByRole("textbox", { name: "Message to Helpful Assistant" })
    const file = new File(["%PDF-1.7"], "invoice.pdf", { type: "application/pdf" })
    await userEvent.upload(hiddenFileInput(), file)
    expect(screen.getByRole("button", { name: "Remove invoice.pdf" })).toBeInTheDocument()
    await writeMessage(
      screen.getByRole("textbox", { name: "Message to Helpful Assistant" }),
      "Read this invoice",
      { send: true },
    )

    expect(
      await screen.findByText(/Here is what I found about "Read this invoice"/),
    ).toBeInTheDocument()
    // Once persisted, the message names its file by its document, which opens.
    expect(await screen.findByRole("button", { name: "Open Attachment" })).toBeInTheDocument()
  })

  it("refuses a file that is not a PDF or an image", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    await screen.findByRole("textbox", { name: "Message to Helpful Assistant" })
    await userEvent.upload(hiddenFileInput(), new File(["a,b"], "rows.csv", { type: "text/csv" }), {
      applyAccept: false,
    })

    expect(await screen.findByText("Attach a PDF, PNG or JPEG file.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Remove rows.csv" })).not.toBeInTheDocument()
  })

  it("shows the form the agent fills in", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    await openInSidePanel(/^Form in progress/)
    const panel = await screen.findByRole("complementary", { name: "Form in progress" })

    expect(definitionsIn(panel)).toEqual({ "Team size": "5", Plan: "Pro", "Start date": "—" })
  })

  it("asks before the agent remembers a fact, which the person can reword", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    expect(await screen.findByText("Works in a team of five")).toBeInTheDocument()
    expect(screen.getByText("The agent remembers")).toBeInTheDocument()
    const proposal = screen
      .getAllByRole("listitem")
      .find((item) => within(item).queryByText("Should the agent remember this?"))
    expect(proposal).toHaveTextContent("Prefers short answers")

    await userEvent.click(screen.getByRole("button", { name: "Reword" }))
    const fact = screen.getByRole("textbox", { name: "The fact to remember" })
    await userEvent.clear(fact)
    await userEvent.type(fact, "Likes short answers")
    await userEvent.click(screen.getByRole("button", { name: "Remember" }))

    expect(await screen.findByText("Likes short answers")).toBeInTheDocument()
    expect(screen.queryByText("Should the agent remember this?")).not.toBeInTheDocument()
  })

  it("shows a fact the agent saves in the memory while the reply goes on", async () => {
    const world = serveDeskWorld()
    const agentId = agentOf(world).id
    const replyId = crypto.randomUUID()
    server.use(
      mockStreamRoute(DeskConversationsRoutes.streamReply, () => {
        // The agent's tool saves the fact on the server, then the stream says so.
        world.memories[agentId] = [
          ...(world.memories[agentId] ?? []),
          buildMemory({ content: "Prefers metric units", status: "saved" }),
        ]
        return [
          { event: { type: "start", messageId: replyId } },
          { event: { type: "notify_client", toolName: TOOL_NAMES.saveMemory } },
          { event: { type: "end", messageId: replyId, fullContent: "Noted." } },
        ]
      }),
    )
    renderApp(conversationUrlOf(world))

    // The side panel's menus name the memory with how many facts the agent remembers.
    await screen.findByText(/Here is a short comparison/)
    expect(await barMenuItems()).toContain("Memory (2)")
    await writeMessage(
      screen.getByRole("textbox", { name: "Message to Helpful Assistant" }),
      "I use metric units",
      { send: true },
    )

    await waitFor(async () => expect(await barMenuItems()).toContain("Memory (3)"))
  })

  it("shows a form the agent fills in while the reply is still being written", async () => {
    const world = serveDeskWorld()
    const conversation = conversationOf(world, { position: 1 })
    const replyId = crypto.randomUUID()
    const stream = openMockStream(DeskConversationsRoutes.streamReply)
    server.use(
      mockStreamRoute(DeskConversationsRoutes.streamReply, () => {
        // The agent's tool saves the form, the stream says so, and the reply goes on.
        conversation.forms = [
          {
            agentId: crypto.randomUUID(),
            agentName: "Helpful Assistant",
            status: "in_progress",
            state: { plan: "Pro" },
            updatedAt: Date.now(),
          },
        ]
        stream.send({ type: "start", messageId: replyId })
        stream.send({ type: "notify_client", toolName: TOOL_NAMES.fillForm })
        return stream.response
      }),
    )
    renderApp(conversationUrlOf(world, { position: 1 }))

    await screen.findByRole("textbox", { name: "Message to Helpful Assistant" })
    expect(await barMenuItems()).not.toContain("Form in progress")
    await writeMessage(
      screen.getByRole("textbox", { name: "Message to Helpful Assistant" }),
      "We pick Pro",
      { send: true },
    )

    try {
      // The stream is still open: the reply has not ended.
      await waitFor(async () => expect(await barMenuItems()).toContain("Form in progress"))
    } finally {
      // Whatever happened above, the stream ends here: it never stays open for the next spec.
      stream.send({ type: "end", messageId: replyId, fullContent: "Noted." })
      stream.close()
    }

    // The reply is over once the person can write again.
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Message to Helpful Assistant" })).toBeEnabled(),
    )
  })

  it("forgets what the agent remembers, one fact or all of them", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    // The memory is the conversation's default tab: the bar's button opens the panel on it.
    await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
    const panel = await screen.findByRole("complementary", { name: "Memory" })
    await userEvent.click(
      within(panel).getByRole("button", { name: 'Forget "Works in a team of five"' }),
    )
    expect(await within(panel).findByText("Prefers short answers")).toBeInTheDocument()
    await waitFor(() =>
      expect(within(panel).queryByText("Works in a team of five")).not.toBeInTheDocument(),
    )

    await userEvent.click(within(panel).getByRole("button", { name: "Forget everything" }))
    const confirmation = await screen.findByRole("alertdialog")
    await userEvent.click(within(confirmation).getByRole("button", { name: "Forget everything" }))

    expect(await screen.findByText("The agent forgot everything about you.")).toBeInTheDocument()
    expect(Object.values(world.memories).flat()).toEqual([])
  })

  it("opens the memory from the panel's menu, beside the forms, as two tabs", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))
    await screen.findByText(/Here is a short comparison/)
    // The bar has one button for the whole panel: no button of the memory's own.
    expect(screen.queryByRole("button", { name: /^Memory/ })).not.toBeInTheDocument()

    // The bar's menu opens the forms alone, then the panel's « + » menu opens the memory.
    await userEvent.hover(screen.getByRole("button", { name: "Show the side panel" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Form in progress" }))
    await screen.findByRole("complementary", { name: "Form in progress" })
    await userEvent.click(screen.getByRole("button", { name: "Open in the panel" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Memory (2)" }))

    // The memory comes in front, with the focus: the forms stay open behind it.
    const memoryTab = await screen.findByRole("tab", { name: "Memory" })
    expect(memoryTab).toHaveAttribute("aria-selected", "true")
    await waitFor(() => expect(memoryTab).toHaveFocus())
    expect(tabTitles()).toEqual(["Form in progress", "Memory"])
    expect(window.localStorage.getItem("desk.memoryPanelOpen")).toBe("true")
  })

  it("opens the memory by itself when the device kept it open, without the focus", async () => {
    window.localStorage.setItem("desk.memoryPanelOpen", "true")
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    const panel = await screen.findByRole("complementary", { name: "Memory" })
    expect(within(panel).getByText("Works in a team of five")).toBeInTheDocument()
    expect(panel.contains(document.activeElement)).toBe(false)
    expect(tabTitles()).toEqual(["Memory"])
  })

  it("stores the memory closed once the person closes its tab", async () => {
    window.localStorage.setItem("desk.memoryPanelOpen", "true")
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))
    await screen.findByRole("complementary", { name: "Memory" })

    await userEvent.click(screen.getByRole("button", { name: "Close the tab Memory" }))

    await waitFor(() => expect(screen.queryByRole("complementary")).not.toBeInTheDocument())
    expect(window.localStorage.getItem("desk.memoryPanelOpen")).toBe("false")
  })

  it("keeps the memory open for the next conversations once the person opens it", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
    await screen.findByRole("complementary", { name: "Memory" })
    expect(window.localStorage.getItem("desk.memoryPanelOpen")).toBe("true")
  })

  it("keeps a memory found open when the agent forgets everything", async () => {
    window.localStorage.setItem("desk.memoryPanelOpen", "true")
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))
    const panel = await screen.findByRole("complementary", { name: "Memory" })

    await userEvent.click(within(panel).getByRole("button", { name: "Forget everything" }))
    const confirmation = await screen.findByRole("alertdialog")
    await userEvent.click(within(confirmation).getByRole("button", { name: "Forget everything" }))

    expect(await within(panel).findByText("The agent remembers nothing about you.")).toBeVisible()
    expect(window.localStorage.getItem("desk.memoryPanelOpen")).toBe("true")
  })

  it("leaves a memory left open hidden beside an agent that remembers nothing", async () => {
    window.localStorage.setItem("desk.memoryPanelOpen", "true")
    const world = buildDeskWorld()
    world.memories = {}
    server.use(...worldHandlers(world))
    renderApp(conversationUrlOf(world))

    await screen.findByText(/Here is a short comparison/)
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    // The memory is not offered: the bar's button opens the forms, the one thing to open.
    expect(await barMenuItems()).toEqual([
      expect.stringMatching(/^Show the side panel/),
      "Form in progress",
    ])
    await userEvent.click(screen.getByRole("button", { name: "Show the side panel" }))
    expect(await screen.findByRole("complementary", { name: "Form in progress" })).toBeVisible()
    // The forms opening say nothing of a memory the person did not see: it stays left open.
    expect(window.localStorage.getItem("desk.memoryPanelOpen")).toBe("true")
  })

  it("opens the forms beside a memory found open, which stays open", async () => {
    window.localStorage.setItem("desk.memoryPanelOpen", "true")
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))
    await screen.findByRole("complementary", { name: "Memory" })

    await openInSidePanel("Form in progress")

    expect(await screen.findByRole("complementary", { name: "Form in progress" })).toBeVisible()
    expect(tabTitles()).toEqual(["Memory", "Form in progress"])
    expect(window.localStorage.getItem("desk.memoryPanelOpen")).toBe("true")
  })

  it("opens a resource of a reply beside the memory", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))
    await userEvent.click(await screen.findByRole("button", { name: "Show the side panel" }))
    await screen.findByRole("complementary", { name: "Memory" })

    await userEvent.click(screen.getByRole("link", { name: /Product tour/ }))

    expect(await screen.findByRole("complementary", { name: "Product tour" })).toBeVisible()
    expect(tabTitles()).toEqual(["Memory", "Product tour"])
    expect(screen.getByRole("tab", { name: "Memory" })).toHaveAttribute("aria-selected", "false")

    // Closing the panel closes every tab, the memory's for good.
    await closeSidePanel()
    await waitFor(() => expect(screen.queryByRole("complementary")).not.toBeInTheDocument())
    expect(window.localStorage.getItem("desk.memoryPanelOpen")).toBe("false")
  })

  it("shows what the agent proposes to remember after the resources of a reply and before its sources", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    const resource = await screen.findByRole("link", { name: /Plan comparison/ })
    const proposal = await screen.findByText("Should the agent remember this?")
    const sources = screen.getByRole("button", { name: "Used 2 sources" })

    expect(
      resource.compareDocumentPosition(proposal) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      proposal.compareDocumentPosition(sources) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it("shows the card of an MCP App while it loads, in a sandboxed frame", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world, { position: 1 }))

    expect(await screen.findByText("Loading the interactive card…")).toBeInTheDocument()
    const frame = await screen.findByTitle("Interactive card")
    expect(frame).toHaveAttribute(
      "sandbox",
      "allow-scripts allow-popups allow-popups-to-escape-sandbox allow-downloads",
    )
  })

  it("shows the tool's text instead of an app the API has no HTML for", async () => {
    const world = serveDeskWorld()
    server.use(mockRoute(DeskConversationsRoutes.getMcpAppsHtml, () => []))
    renderApp(conversationUrlOf(world, { position: 1 }))

    expect(
      await screen.findByText("Three releases this month: 2.1, 2.2 and 2.3."),
    ).toBeInTheDocument()
    expect(screen.queryByTitle("Interactive card")).not.toBeInTheDocument()
  })

  it("sends every annotated passage of a reply with the next message, naming the reply", async () => {
    const world = serveDeskWorld()
    const replyId = required(savedMessagesOf(world).at(-1), "the reply").id
    renderApp(conversationUrlOf(world))

    const select = (element: HTMLElement, start: number, end: number) => {
      const text = required(element.firstChild, "the text of the passage")
      const range = document.createRange()
      range.setStart(text, start)
      range.setEnd(text, end)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
      fireEvent.mouseUp(element)
    }
    const noteBox = async () => {
      await userEvent.click(await screen.findByRole("button", { name: "Annotate" }))
      return screen.findByRole("textbox", { name: "Your note on this passage" })
    }

    // A note left for another passage is kept, as one added with Enter.
    select(await screen.findByText(/The Pro plan also adds/), 4, 12)
    await userEvent.type(await noteBox(), "is it billed per seat?")
    select(screen.getByText(/shared workspaces/), 0, 17)
    await writeMessage(await noteBox(), "how many?", { send: true })

    await userEvent.click(screen.getByRole("button", { name: "Send with 2 annotations" }))

    expect(await screen.findByRole("button", { name: "Send" })).toBeDisabled()
    await waitFor(() =>
      expect(savedMessagesOf(world)).toContainEqual(
        expect.objectContaining({
          role: "user",
          content: [
            `<quote reply="${replyId}" occurrence="1">Pro plan</quote> is it billed per seat?`,
            `<quote reply="${replyId}" occurrence="1">shared workspaces</quote> how many?`,
          ].join("\n"),
        }),
      ),
    )
  })

  it("reports a problem with a reply", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    // The greeting's button, then the reply's.
    const [, reportButton] = await screen.findAllByRole("button", { name: "Report a problem" })
    await userEvent.click(required(reportButton, "the reply's report button"))
    const dialog = await screen.findByRole("dialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Send the report" }))
    expect(
      await within(dialog).findByText(/Describe the problem in a few words/),
    ).toBeInTheDocument()

    await userEvent.type(within(dialog).getByLabelText("What went wrong?"), "The table is wrong.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Send the report" }))

    expect(await screen.findByText("Thank you. Your report was sent.")).toBeInTheDocument()
    const [, reply] = savedMessagesOf(world).filter((message) => message.role === "assistant")
    expect(world.feedbacks).toEqual([
      { agentMessageId: reply?.id, rating: "negative", content: "The table is wrong." },
    ])
  })

  it("gives a thumbs-up to a reply in one click", async () => {
    const world = serveDeskWorld()
    renderApp(conversationUrlOf(world))

    // The greeting's button, then the reply's.
    const [, goodReplyButton] = await screen.findAllByRole("button", { name: "Good reply" })
    await userEvent.click(required(goodReplyButton, "the reply's thumbs-up"))

    expect(await screen.findByText("Thank you for your feedback.")).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(goodReplyButton).toHaveAttribute("aria-pressed", "true")
    const [, reply] = savedMessagesOf(world).filter((message) => message.role === "assistant")
    expect(world.feedbacks).toEqual([{ agentMessageId: reply?.id, rating: "positive" }])
  })

  it("is not found when its id in the URL is not an id, without asking the API", async () => {
    const world = serveDeskWorld()
    const requests: string[] = []
    server.events.on("request:start", ({ request }) => {
      requests.push(new URL(request.url).pathname)
    })
    renderApp(`${agentUrlOf(world)}/as/not-an-id`)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
    expect(requests.some((path) => path.includes("not-an-id"))).toBe(false)
    server.events.removeAllListeners()
  })

  it("does not come back with the browser's back button once deleted", async () => {
    const world = serveDeskWorld()
    const { router } = renderApp(conversationUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "More actions" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
    await userEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }),
    )
    await screen.findByRole("heading", { name: "How can I help you today?" })
    router.history.back()

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })

  it("is not found when it is not the person's", async () => {
    const world = serveDeskWorld()
    renderApp(`${agentUrlOf(world)}/as/${crypto.randomUUID()}`)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })
})
