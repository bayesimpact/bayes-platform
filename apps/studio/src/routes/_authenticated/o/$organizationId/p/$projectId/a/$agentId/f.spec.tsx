import {
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
  TRACE_READ_PERMISSION,
} from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildMe } from "@/test/factories/account.factory"
import { buildMessageFeedback } from "@/test/factories/feedback.factory"
import { buildAgentSettingsWorld, buildStudioWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf, routerPathOf } from "@/test/studio-urls"

describe("the feedback on an agent's replies", () => {
  it("opens from the sidebar, and lists each reply with what was said of it", async () => {
    const world = buildStudioWorld()
    const [agent] = world.agents
    world.feedbacks[required(agent, "the agent").id] = [
      buildMessageFeedback(),
      buildMessageFeedback({
        rating: "positive",
        content: "",
        agentMessageContent: "You can change plan at any time.",
      }),
    ]
    server.use(...worldHandlers(world))
    const { router } = renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("link", { name: "Feedback" }))

    expect(await screen.findByRole("heading", { name: "Feedback" })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routerPathOf(`${agentUrlOf(world)}/f`))
    const [reported, liked] = screen
      .getAllByRole("listitem")
      .filter((item) => within(item).queryByText(/^Session ID:/))
    expect(reported).toHaveTextContent("The price is the yearly one, not the monthly one.")
    expect(reported).toHaveTextContent("Reported problem")
    expect(liked).toHaveTextContent("Good answer")
    expect(liked).toHaveTextContent("You can change plan at any time.")
    // A page about the agent is not its playground: it wears no frame of it.
    expect(screen.queryByText("Playground")).not.toBeInTheDocument()
  })

  it("says so when nobody left a feedback yet", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/f`)

    expect(await screen.findByText("No feedback yet")).toBeInTheDocument()
  })

  it("saves a reported reply as a test case, starting from the report", async () => {
    const me = buildMe()
    const world = buildStudioWorld()
    const [agent] = world.agents
    for (const project of world.projects) {
      project.permissions.push(EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION)
    }
    world.testCaseDatasets = [{ id: crypto.randomUUID(), name: "Regression set", recordCount: 4 }]
    world.feedbacks[required(agent, "the agent").id] = [
      // The person's own feedback: it is on a conversation they may read.
      buildMessageFeedback({ userId: me.user.id }),
      buildMessageFeedback({ content: "Someone else's report." }),
    ]
    server.use(...worldHandlers(world, me))
    renderApp(`${agentUrlOf(world)}/f`)

    const save = await screen.findByRole("button", { name: "Save as test case" })
    // The other person's conversation is not theirs to read: no test case from it.
    expect(screen.getAllByRole("button", { name: "Save as test case" })).toHaveLength(1)
    await waitFor(() => expect(save).toBeEnabled())
    await userEvent.click(save)

    const dialog = await screen.findByRole("dialog", { name: "Save as test case" })
    expect(within(dialog).getByRole("radio", { name: /^Bad answer/ })).toBeChecked()
    expect(
      within(dialog).getByRole("textbox", { name: "What is wrong with this answer?" }),
    ).toHaveValue("The price is the yearly one, not the monthly one.")
  })

  it("links to the trace of a reply's session, for a person who may read traces", async () => {
    const world = buildStudioWorld()
    const [agent] = world.agents
    world.feedbacks[required(agent, "the agent").id] = [
      buildMessageFeedback({ traceUrl: "https://traces.example.org/sessions/2" }),
    ]
    server.use(...worldHandlers(world, buildMe({ globalPermissions: [TRACE_READ_PERMISSION] })))
    renderApp(`${agentUrlOf(world)}/f`)
    await screen.findByText("Reported problem", { exact: false })

    await userEvent.keyboard("{Control}")

    expect(await screen.findByRole("link", { name: /^Trace/ })).toHaveAttribute(
      "href",
      "https://traces.example.org/sessions/2",
    )
  })

  it("is not found for a person who may not change the agent, nor for an extraction agent", async () => {
    const world = buildStudioWorld()
    for (const agent of world.agents) agent.permissions = []
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/f`)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Feedback" })).not.toBeInTheDocument()
  })

  it("has no link in the sidebar of an extraction agent", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world, "Document Reader"))

    await screen.findByRole("button", { name: "Settings" })
    expect(screen.queryByRole("link", { name: "Feedback" })).not.toBeInTheDocument()
  })
})
