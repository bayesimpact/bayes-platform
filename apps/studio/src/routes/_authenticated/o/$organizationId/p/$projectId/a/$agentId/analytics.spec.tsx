import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import {
  type AgentAnalyticsDay,
  buildAgentSettingsWorld,
  buildStudioWorld,
  type StudioWorld,
} from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentUrlOf } from "@/test/studio-urls"

const DAY = 24 * 60 * 60 * 1000

/** A day some days ago, as the API names it. Days 1 to 5 are in the last 7 days in any time zone. */
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString().slice(0, 10)

const analyticsDay = (overrides: Partial<AgentAnalyticsDay>): AgentAnalyticsDay => ({
  date: daysAgo(1),
  conversations: 0,
  averageQuestions: 0,
  emptySessions: 0,
  categories: {},
  uncategorized: 0,
  ...overrides,
})

/** The analytics of the world's first agent, which sorts its conversations into categories. */
function addAnalytics(world: StudioWorld, days: AgentAnalyticsDay[]) {
  world.agentAnalytics[required(world.agents[0], "the agent").id] = days
}

const TWO_DAYS = [
  analyticsDay({
    date: daysAgo(2),
    conversations: 12,
    averageQuestions: 3,
    categories: { Pricing: 9, Support: 2 },
    uncategorized: 3,
  }),
  analyticsDay({
    date: daysAgo(3),
    conversations: 8,
    averageQuestions: 2.5,
    categories: { Pricing: 3, Support: 2 },
    uncategorized: 2,
  }),
]

/** The card of a metric, by its title. */
const cardOf = (title: string) =>
  required(screen.getByRole("heading", { name: title }).closest("section"), `the card ${title}`)

describe("the analytics of an agent", () => {
  it("shows no side panel button, since the page has no panel to open", async () => {
    const world = buildAgentSettingsWorld()
    addAnalytics(world, TWO_DAYS)
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))
    // The playground offers its settings in the side panel.
    expect(await screen.findByRole("button", { name: "Show the side panel" })).toBeInTheDocument()

    await userEvent.click(await screen.findByRole("link", { name: "Analytics" }))
    expect(await screen.findByRole("heading", { name: "Agent analytics" })).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Show the side panel" })).not.toBeInTheDocument(),
    )

    // Nor does the panel's shortcut open anything: ⌘J, or Ctrl+J outside Apple systems.
    await userEvent.keyboard("{Meta>}{Control>}j{/Control}{/Meta}")
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
  })

  it("opens from the sidebar, and shows each metric with its total and its days", async () => {
    const world = buildAgentSettingsWorld()
    addAnalytics(world, TWO_DAYS)
    server.use(...worldHandlers(world))
    renderApp(agentUrlOf(world))

    await userEvent.click(await screen.findByRole("link", { name: "Analytics" }))
    expect(await screen.findByRole("heading", { name: "Agent analytics" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Date range: Last 7 days" })).toBeInTheDocument()

    const conversations = cardOf("Conversations per day")
    expect(
      within(conversations).getByRole("columnheader", { name: "Total conversations" }),
    ).toBeInTheDocument()
    expect(within(conversations).getByText("20")).toBeInTheDocument()
    // Every value is in a table too, which screen readers read.
    const table = within(conversations).getByRole("table", { name: "Conversations per day" })
    expect(within(table).getByRole("cell", { name: "12" })).toBeInTheDocument()
    expect(within(table).getByRole("cell", { name: "8" })).toBeInTheDocument()

    const questions = cardOf("Avg. user questions per session")
    expect(within(questions).getByRole("columnheader", { name: "Per day" })).toBeInTheDocument()
    expect(within(questions).getByRole("cell", { name: "2.5" })).toBeInTheDocument()
    // No session was opened without a question: nothing says so.
    expect(screen.queryByText(/opened without a question/)).not.toBeInTheDocument()
  })

  it("shows the value of a day to the keyboard, which walks the days", async () => {
    const world = buildAgentSettingsWorld()
    addAnalytics(world, TWO_DAYS)
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/analytics`)

    const days = await screen.findByRole("slider", { name: "Conversations per day" })
    const table = screen.getByRole("table", { name: "Conversations per day" })
    const rows = within(table).getAllByRole("row").slice(1)
    const index = rows.findIndex((row) => within(row).queryByRole("cell", { name: "12" }))
    expect(index).toBeGreaterThan(-1)

    fireEvent.focus(days)
    fireEvent.change(days, { target: { value: String(index) } })
    const readout = within(cardOf("Conversations per day")).getByTestId("chart-readout")
    expect(within(readout).getByText("12")).toBeInTheDocument()
    expect(within(readout).getByText("Total conversations")).toBeInTheDocument()
    expect(days).toHaveAttribute("aria-valuetext", expect.stringContaining(": 12 ("))

    fireEvent.blur(days)
    expect(screen.queryByTestId("chart-readout")).not.toBeInTheDocument()
  })

  it("says how many sessions without a question were left out", async () => {
    const world = buildAgentSettingsWorld()
    addAnalytics(world, [analyticsDay({ date: daysAgo(2), conversations: 20, emptySessions: 2 })])
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/analytics`)

    expect(
      await screen.findByText(
        "2 sessions opened without a question are not counted (9% of 22 sessions).",
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("warns when most sessions were opened without a question", async () => {
    const world = buildAgentSettingsWorld()
    addAnalytics(world, [analyticsDay({ date: daysAgo(2), conversations: 20, emptySessions: 30 })])
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/analytics`)
    const warning = await screen.findByRole("alert")
    expect(within(warning).getByText("Most sessions have no question")).toBeInTheDocument()
    expect(within(warning).getByText(/30 of 50 sessions \(60%\)/)).toBeInTheDocument()
  })

  it("ranks the categories by their conversations, and opens one on its days", async () => {
    const world = buildAgentSettingsWorld()
    addAnalytics(world, TWO_DAYS)
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/analytics`)

    await screen.findByRole("heading", { name: "Conversations by category" })
    const ranking = cardOf("Conversations by category")
    await waitFor(() => expect(within(ranking).getAllByRole("listitem")).toHaveLength(3))
    const [pricing, support, uncategorized] = within(ranking).getAllByRole("listitem")
    // A share is taken on the 20 conversations of the period.
    expect(within(required(pricing, "the first row")).getByText("Pricing")).toBeInTheDocument()
    expect(within(required(pricing, "the first row")).getByText("60%")).toBeInTheDocument()
    expect(within(required(support, "the second row")).getByText("Support")).toBeInTheDocument()
    expect(within(required(support, "the second row")).getByText("4")).toBeInTheDocument()
    // What no category tagged comes last, whatever its count.
    expect(
      within(required(uncategorized, "the last row")).getByText("Uncategorized"),
    ).toBeInTheDocument()
    expect(within(required(uncategorized, "the last row")).getByText("25%")).toBeInTheDocument()

    const row = within(required(pricing, "the first row")).getByRole("button")
    expect(row).toHaveAttribute("aria-expanded", "false")
    await userEvent.click(row)
    expect(row).toHaveAttribute("aria-expanded", "true")
    const detail = within(ranking).getByRole("table", { name: "Conversations per day: Pricing" })
    expect(within(detail).getByRole("cell", { name: "9" })).toBeInTheDocument()

    // One row at a time: another one closes it.
    await userEvent.click(within(required(support, "the second row")).getByRole("button"))
    expect(row).toHaveAttribute("aria-expanded", "false")
  })

  it("says so when no conversation of the period has a category", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/analytics`)

    expect(
      await screen.findByText("No categorized sessions found in this date range."),
    ).toBeInTheDocument()
  })

  it("hides the ranking of an agent that has no category", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, "Writing Helper")}/analytics`)

    expect(await screen.findByRole("heading", { name: "Agent analytics" })).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "Conversations by category" }),
    ).not.toBeInTheDocument()
  })

  it("covers the last 30 days, or the days the person picks", async () => {
    const world = buildAgentSettingsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/analytics`)

    await userEvent.click(await screen.findByRole("button", { name: "Date range: Last 7 days" }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Last 30 days" }))
    expect(
      await screen.findByRole("button", { name: "Date range: Last 30 days" }),
    ).toBeInTheDocument()
    const spanOf = (range: { startAt: number; endAt: number }) =>
      Math.round((range.endAt - range.startAt) / DAY)
    await waitFor(() =>
      expect(spanOf(required(world.analyticsRanges.at(-1), "the last period asked"))).toBe(30),
    )

    await userEvent.click(screen.getByRole("button", { name: "Date range: Last 30 days" }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Custom" }))
    // A custom period starts from the days on screen.
    const from = await screen.findByLabelText("From")
    const to = screen.getByLabelText("To")
    expect(spanOf(required(world.analyticsRanges.at(-1), "the last period asked"))).toBe(30)

    fireEvent.change(from, { target: { value: (to as HTMLInputElement).value } })
    await waitFor(() =>
      expect(spanOf(required(world.analyticsRanges.at(-1), "the last period asked"))).toBe(1),
    )
  })

  it("is not found in a project without the analytics", async () => {
    const world = buildStudioWorld()
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world)}/analytics`)
    expect(await screen.findByText("Page not found")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Analytics" })).not.toBeInTheDocument()
  })

  it("is not found for an extraction agent", async () => {
    const world = buildAgentSettingsWorld()
    const extraction = required(
      world.agents.find((agent) => agent.type === "extraction"),
      "the extraction agent",
    )
    server.use(...worldHandlers(world))
    renderApp(`${agentUrlOf(world, extraction.name)}/analytics`)
    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })
})
