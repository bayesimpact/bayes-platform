import { openInSidePanel } from "@bayes-platform/app-ui/testing/side-panel"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildFormAgentWorld } from "@/test/factories/studio-world.factory"
import { writeMessage } from "@/test/message-box"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf, sessionUrlOf } from "@/test/studio-urls"

const CONVERSATION = "Refund after a downgrade"

/** Opens the forms of the conversation, beside it. */
async function openForms() {
  // The first page of a spec loads the app's code too: it takes longer than a query's wait.
  await screen.findByRole(
    "button",
    { name: /^(Show the side panel|Open in the panel)$/ },
    { timeout: 3000 },
  )
  await openInSidePanel(/^Form in progress/)
  return screen.findByRole("complementary", { name: "Form in progress" })
}

describe("the form of the agent of a playground conversation", () => {
  it("is there before the agent wrote in it, empty, with the fields of the draft the playground runs", async () => {
    const world = buildFormAgentWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    const panel = await openForms()

    expect(within(panel).getByText("Title")).toBeInTheDocument()
    expect(within(panel).getByText("Summary")).toBeInTheDocument()
    // Nothing is noted yet: each field shows a dash.
    expect(within(panel).getAllByText("—")).toHaveLength(2)
    // The version in production asks another field, which the draft does not.
    expect(within(panel).queryByText("Topic")).not.toBeInTheDocument()
  })

  it("keeps what the agent noted, on the fields of the version the playground runs", async () => {
    const world = buildFormAgentWorld()
    const [agent] = world.agents
    const session = required(
      Object.values(world.conversationSessions)
        .flat()
        .find((candidate) => candidate.title === CONVERSATION),
      "the conversation",
    )
    // The API describes the form with the newest saved version, whatever the playground runs.
    session.forms = [
      {
        agentId: required(agent, "the agent").id,
        status: "in_progress",
        state: { title: "Refund of a yearly plan" },
        outputJsonSchema: { properties: { topic: { type: "string" } } },
        updatedAt: Date.now(),
      },
    ]
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    const panel = await openForms()

    expect(within(panel).getByText("Refund of a yearly plan")).toBeInTheDocument()
    expect(within(panel).getByText("Summary")).toBeInTheDocument()
    expect(within(panel).queryByText("Topic")).not.toBeInTheDocument()
  })

  it("takes the fields of the version the person chooses", async () => {
    const world = buildFormAgentWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))
    const panel = await openForms()

    await userEvent.click(
      await screen.findByRole("button", { name: /^Settings version new messages run with: / }),
    )
    await userEvent.click(await screen.findByRole("menuitemradio", { name: /^v2/ }))

    expect(await within(panel).findByText("Topic")).toBeInTheDocument()
    expect(within(panel).queryByText("Title")).not.toBeInTheDocument()
  })

  it("shows from the first message of a new conversation, and not before", async () => {
    const world = buildFormAgentWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    const messageBox = await screen.findByRole(
      "textbox",
      { name: /^Message to/ },
      { timeout: 3000 },
    )
    // The settings are all the panel offers yet: its « + » menu has nothing more to open.
    await userEvent.click(screen.getByRole("button", { name: "Show the side panel" }))
    await screen.findByRole("complementary", { name: "Settings" })
    expect(screen.queryByRole("button", { name: "Open in the panel" })).not.toBeInTheDocument()

    await writeMessage(messageBox, "Can we pay monthly?", { send: true })

    const panel = await openForms()
    expect(within(panel).getByText("Title")).toBeInTheDocument()
  })
})
