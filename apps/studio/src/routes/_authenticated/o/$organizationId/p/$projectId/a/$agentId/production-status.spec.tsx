import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { agentPageLinks } from "@/routes/-components/agent-page-links"
import {
  buildAgentPagesWorld,
  buildExtractionAgentWorld,
  buildNeverSavedAgentWorld,
  buildStudioWorld,
} from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf, extractionUrlsOf, sessionUrlOf } from "@/test/studio-urls"

/**
 * Finds the paragraph that holds a text, its links included: a link says to screen readers that
 * it opens a new tab, which the text leaves out.
 */
const withText = (text: string) => (_content: string, element: Element | null) =>
  element?.tagName === "P" && element.textContent?.replace("(opens in a new tab)", "") === text

const IN_PRODUCTION = withText(
  "The app, the embed and the public API start new conversations with this version.",
)
const NOT_IN_PRODUCTION =
  "Save a version to make this agent available in the app, the embed and the public API."

describe("the version in production, in the sidebar of an agent", () => {
  it("names the version on a new conversation, and opens a dialog about it", async () => {
    const world = buildStudioWorld()
    const agent = required(world.agents[0], "the agent")
    const production = required(
      world.agentVersions[agent.id]?.find((version) => version.isProduction),
      "the version in production",
    )
    const description = "Shorter answers about the plans. ".repeat(12).trim()
    production.description = description
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    // The sidebar gives it one line, with its number only.
    await userEvent.click(await screen.findByRole("button", { name: "In production v2" }))

    // The dialog says the rest: the version's name, its whole description, then what it means.
    const dialog = await screen.findByRole("dialog", { name: "In production v2" })
    expect(within(dialog).getByText("Spring release")).toBeInTheDocument()
    expect(within(dialog).getByText(description)).toBeInTheDocument()
    expect(within(dialog).getByText(IN_PRODUCTION)).toBeInTheDocument()
    // The app the dialog names opens the agent there, in a new tab.
    const app = within(dialog).getByRole("link", { name: /^app/ })
    expect(app.getAttribute("href")).toMatch(new RegExp(`^/app/o/.+/p/.+/a/${agent.id}$`))
    expect(app).toHaveAttribute("target", "_blank")

    // It opens the history on the version in production, and closes.
    await userEvent.click(within(dialog).getByRole("button", { name: "Version history" }))

    const sheet = await screen.findByRole("dialog", { name: "Version history" })
    expect(await within(sheet).findByRole("heading", { name: /^Version 2/ })).toBeInTheDocument()
    expect(screen.queryByRole("dialog", { name: "In production v2" })).not.toBeInTheDocument()
  })

  it("names the version just put in production, from the history it opens", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "In production v2" }))
    const dialog = await screen.findByRole("dialog", { name: "In production v2" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Version history" }))
    const sheet = await screen.findByRole("dialog", { name: "Version history" })
    await userEvent.click(within(sheet).getByRole("button", { name: /^Version 1/ }))
    await userEvent.click(within(sheet).getByRole("button", { name: "Put in production" }))
    const confirmation = await screen.findByRole("alertdialog", {
      name: "Put version 1 in production?",
    })
    await userEvent.click(within(confirmation).getByRole("button", { name: "Put in production" }))

    // The sheet closes, and the sidebar names the new version.
    expect(await screen.findByRole("button", { name: "In production v1" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "In production v2" })).not.toBeInTheDocument()
  })

  it("shows on an open conversation", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, "Refund after a downgrade"))

    expect(await screen.findByRole("button", { name: "In production v2" })).toBeInTheDocument()
  })

  it("says that an agent never saved is not in production, and opens the history to save it", async () => {
    const world = buildNeverSavedAgentWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "Not in production" }))

    const dialog = await screen.findByRole("dialog", { name: "Not in production" })
    expect(within(dialog).getByText(NOT_IN_PRODUCTION)).toBeInTheDocument()
    expect(within(dialog).queryByText(IN_PRODUCTION)).not.toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole("button", { name: "Version history" }))

    const sheet = await screen.findByRole("dialog", { name: "Version history" })
    expect(await within(sheet).findByRole("heading", { name: /^Version 1/ })).toBeInTheDocument()
  })

  it("shows on the playground of an extraction agent", async () => {
    const world = buildExtractionAgentWorld()
    server.use(...worldHandlers(world))
    renderApp(extractionUrlsOf(world).newExtractionUrl)

    expect(await screen.findByRole("button", { name: "Not in production" })).toBeInTheDocument()
  })

  it("only says the version to a person who may not change the agent", async () => {
    const world = buildStudioWorld()
    const agent = required(world.agents[0], "the agent")
    agent.permissions = []
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "In production v2" }))

    const dialog = await screen.findByRole("dialog", { name: "In production v2" })
    expect(within(dialog).getByText("Spring release")).toBeInTheDocument()
    expect(within(dialog).getByText(IN_PRODUCTION)).toBeInTheDocument()
    expect(
      within(dialog).queryByRole("button", { name: "Version history" }),
    ).not.toBeInTheDocument()
  })

  it("sits at the bottom of the sidebar, above the links to the pages about the agent", async () => {
    const world = buildAgentPagesWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/f`)

    expect(await screen.findByRole("heading", { name: "Feedback" })).toBeInTheDocument()
    const mark = screen.getByRole("button", { name: /^(In|Not in) production/ })
    const feedback = screen.getByRole("link", { name: "Feedback" })
    expect(mark.compareDocumentPosition(feedback)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    // The history comes first: the group about the agent is the foot of the sidebar.
    const history = await screen.findByText("No playground conversations yet")
    expect(history.compareDocumentPosition(mark)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    const personMenu = screen.getByRole("button", { name: /Alex Example/ })
    expect(feedback.compareDocumentPosition(personMenu)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it("stands alone while the links to the pages about the agent are hidden", async () => {
    agentPageLinks.isShown = false
    const world = buildAgentPagesWorld()
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(await screen.findByRole("button", { name: /^(In|Not in) production/ })).toBeVisible()
    for (const name of ["Rename agent", "Embed", "Conversation categories"]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument()
    }
    for (const name of ["Analytics", "Feedback", "Members", "Safety"]) {
      expect(screen.queryByRole("link", { name })).not.toBeInTheDocument()
    }
  })

  it("shows to a person who may open none of the pages about the agent", async () => {
    const world = buildStudioWorld()
    const agent = required(world.agents[0], "the agent")
    agent.permissions = []
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    expect(await screen.findByRole("button", { name: "In production v2" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Feedback" })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Members" })).not.toBeInTheDocument()
  })

  it("is followed by the link to the agent in the Studio, which opens in a new tab", async () => {
    agentPageLinks.isShown = false
    const world = buildStudioWorld()
    const agent = required(world.agents[0], "the agent")
    agent.permissions = []
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    const mark = await screen.findByRole("button", { name: "In production v2" })
    const studio = screen.getByRole("link", { name: "Open in the Studio (opens in a new tab)" })
    expect(studio.getAttribute("href")).toMatch(new RegExp(`^/studio/o/.+/p/.+/a/${agent.id}$`))
    expect(studio).toHaveAttribute("target", "_blank")
    expect(mark.compareDocumentPosition(studio)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })
})
