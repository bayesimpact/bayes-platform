import {
  EVALUATION_UI_READ_PERMISSION,
  TRACE_READ_PERMISSION,
} from "@bayes-platform/studio-contracts"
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
import { agentUrlOf, routerPathOf, sessionUrlOf } from "@/test/studio-urls"

const CONVERSATION = "Refund after a downgrade"

/** The session of the world's agent with this title. */
const sessionOf = (world: StudioWorld, title: string) =>
  required(
    Object.values(world.conversationSessions)
      .flat()
      .find((session) => session.title === title),
    `the conversation "${title}"`,
  )

describe("the bar above an open playground conversation", () => {
  it("deletes the conversation after a confirmation, and opens the agent's first page", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(sessionUrlOf(world, CONVERSATION))

    // The bar deletes the conversation once the sidebar, which also does, is hidden. The page
    // first: the skeleton shown while it loads has a sidebar of its own, which a click would hide.
    await screen.findByRole("button", { name: /Settings/ }, { timeout: 3000 })
    await userEvent.click(screen.getByRole("button", { name: "Hide the sidebar" }))
    await userEvent.click(await screen.findByRole("button", { name: "Delete this conversation" }))
    const confirmation = await screen.findByRole("alertdialog", {
      name: "Delete this conversation?",
    })
    await userEvent.click(within(confirmation).getByRole("button", { name: "Delete" }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(routerPathOf(agentUrlOf(world))),
    )
    expect(
      Object.values(world.conversationSessions)
        .flat()
        .some((session) => session.title === CONVERSATION),
    ).toBe(false)
  })

  it("shows the deletion beside the agent's name, and only once the sidebar is hidden", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))
    /** Whether the deletion sits just after the name of the bar, at its start. */
    const isBesideTheName = () =>
      screen
        .getByRole("button", { name: "Delete this conversation" })
        .closest('[data-slot="header-title-end"]') !== null

    // The open sidebar deletes the conversation from its history: the bar does not.
    await screen.findByRole("button", { name: /Settings/ })
    expect(
      screen.queryByRole("button", { name: "Delete this conversation" }),
    ).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Hide the sidebar" }))

    await screen.findByRole("button", { name: "Delete this conversation" })
    expect(isBesideTheName()).toBe(true)
    const bar = required(
      screen.getByRole("button", { name: "Delete this conversation" }).closest("header"),
      "the top bar",
    )
    expect(within(bar).getByText("Helpful Assistant")).toBeInTheDocument()
    // It still deletes from there.
    await userEvent.click(screen.getByRole("button", { name: "Delete this conversation" }))
    expect(
      await screen.findByRole("alertdialog", { name: "Delete this conversation?" }),
    ).toBeInTheDocument()
  })

  it("says when the conversation started, with the sidebar open or hidden", async () => {
    const world = buildStudioWorld()
    const session = sessionOf(world, CONVERSATION)
    session.createdAt = Date.UTC(2026, 11, 1, 20, 30)
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    const date = await screen.findByText(
      new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(
        session.createdAt,
      ),
    )
    expect(date).toHaveAttribute("datetime", "2026-12-01T20:30:00.000Z")

    await userEvent.click(screen.getByRole("button", { name: "Hide the sidebar" }))
    expect(await screen.findByRole("button", { name: "Show the sidebar" })).toBeInTheDocument()
    expect(date).toBeInTheDocument()
  })

  it("shows the link to the trace when the Control key asks, to a person who may read traces", async () => {
    const world = buildStudioWorld()
    sessionOf(world, CONVERSATION).traceUrl = "https://traces.example.org/sessions/1"
    server.use(...worldHandlers(world, buildMe({ globalPermissions: [TRACE_READ_PERMISSION] })))
    renderApp(sessionUrlOf(world, CONVERSATION))
    await screen.findByRole("button", { name: /Settings/ })
    await waitFor(() => expect(sessionOf(world, CONVERSATION).traceUrl).toBeDefined())

    expect(screen.queryByRole("link", { name: /^Trace/ })).not.toBeInTheDocument()
    await userEvent.keyboard("{Control}")

    expect(await screen.findByRole("link", { name: /^Trace/ })).toHaveAttribute(
      "href",
      "https://traces.example.org/sessions/1",
    )
  })

  it("keeps the trace from a person who may not read traces", async () => {
    const world = buildStudioWorld()
    sessionOf(world, CONVERSATION).traceUrl = "https://traces.example.org/sessions/1"
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))
    await screen.findByText(/It depends on your plan/)

    await userEvent.keyboard("{Control}")

    expect(screen.queryByRole("link", { name: /^Trace/ })).not.toBeInTheDocument()
  })
})

describe("a sub-agent in a playground conversation", () => {
  /** A conversation of the settings world's agent, which calls the Writing Helper. */
  function buildHandoffWorld() {
    const world = buildAgentSettingsWorld()
    const [assistant, writer] = world.agents
    const base = buildStudioWorld()
    const [baseAgent] = base.agents
    const sessions = base.conversationSessions[required(baseAgent, "the base agent").id] ?? []
    world.conversationSessions[required(assistant, "the agent").id] = sessions
    world.messages = base.messages
    world.messageRevisions = base.messageRevisions
    return { world, writer: required(writer, "the sub-agent") }
  }

  it("names the sub-agent that holds the conversation, and on the replies it wrote itself", async () => {
    const { world, writer } = buildHandoffWorld()
    const session = sessionOf(world, CONVERSATION)
    session.activeAgentId = writer.id
    const reply = required(
      (world.messages[session.id] ?? []).find((message) => message.role === "assistant"),
      "a reply",
    )
    world.messageRevisions[reply.id] = 7
    world.messageAgents[reply.id] = writer.id
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    expect(await screen.findByText("Talking to Writing Helper")).toBeInTheDocument()
    // The reply names the sub-agent, in the place of a version that is none of this agent's.
    expect(await screen.findByText("Writing Helper")).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Answered with version 7" }),
    ).not.toBeInTheDocument()
  })
})

describe("the form of a relay sub-agent", () => {
  it("shows what a sub-agent filled in its own sub-session, beside the conversation", async () => {
    const world = buildStudioWorld()
    // The conversation itself holds no form: its relay sub-agents each fill one in a sub-session.
    const outputJsonSchema = {
      properties: { title: { type: "string", description: "A short title of the request" } },
    }
    world.subSessions[sessionOf(world, CONVERSATION).id] = [
      {
        agentId: crypto.randomUUID(),
        agentName: "Ticket Writer",
        outputJsonSchema,
        session: { forms: [] },
      },
      {
        agentId: crypto.randomUUID(),
        agentName: "Plan Advisor",
        outputJsonSchema,
        session: { forms: [] },
      },
    ]
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    await userEvent.click(await screen.findByRole("button", { name: "Form in progress" }))
    const panel = await screen.findByRole("complementary", { name: "What the agent noted" })
    // With several forms, each names the agent that fills it.
    expect(within(panel).getByRole("heading", { name: "Ticket Writer" })).toBeInTheDocument()
    expect(within(panel).getByRole("heading", { name: "Plan Advisor" })).toBeInTheDocument()
  })

  it("offers no form in a conversation without one", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    await screen.findByText(/It depends on your plan/)
    expect(screen.queryByRole("button", { name: "Form in progress" })).not.toBeInTheDocument()
  })
})

describe("the ways out to the other apps, in the More menu", () => {
  it("opens the agent in the app its users see, with its version in production", async () => {
    const world = buildStudioWorld()
    const [agent] = world.agents
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    const app = await screen.findByRole("menuitem", { name: /^App/ })
    expect(app).toHaveTextContent("Productionv2")
    expect(app.getAttribute("href")).toMatch(new RegExp(`^/app/o/.+/p/.+/a/${agent?.id}$`))
    // The evaluation opens to who may open it.
    expect(screen.queryByRole("menuitem", { name: /^Evaluation/ })).not.toBeInTheDocument()
  })

  it("opens the evaluation of the agent's type, for a person who may open it", async () => {
    const world = buildStudioWorld()
    for (const project of world.projects) project.permissions.push(EVALUATION_UI_READ_PERMISSION)
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    expect(
      (await screen.findByRole("menuitem", { name: /^Evaluation/ })).getAttribute("href"),
    ).toMatch(/^\/eval\/o\/.+\/p\/.+\/conversation$/)
  })
})
