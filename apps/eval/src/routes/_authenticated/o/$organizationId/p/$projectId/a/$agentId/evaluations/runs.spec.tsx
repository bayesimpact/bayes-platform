import { TRACE_READ_PERMISSION } from "@bayes-platform/eval-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { conversationDatasetUrlOf, conversationRunUrlOf, evaluationsUrlOf } from "@/test/eval-urls"
import { buildMe } from "@/test/factories/account.factory"
import {
  buildConversationRunSeriesWorld,
  buildEvalWorld,
  buildRunReaderWorld,
} from "@/test/factories/eval-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"

const rowCount = () => screen.getAllByRole("row").length - 1

describe("a conversation run's page", () => {
  it("keeps the filter of its results in the URL", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${conversationRunUrlOf(world, "completed")}?result=errors`)

    // The URL names the filter: the page opens on the errors.
    const filters = await screen.findByRole("group", { name: "Filter the results" })
    expect(rowCount()).toBe(1)
    expect(screen.getByText("The model did not answer in time.")).toBeInTheDocument()

    await userEvent.click(within(filters).getByRole("button", { name: "Low scores (1)" }))
    await waitFor(() => expect(router.state.location.search).toMatchObject({ result: "lowScores" }))

    await userEvent.click(within(filters).getByRole("button", { name: "All (12)" }))
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty("result"))
    expect(rowCount()).toBe(12)
  })

  it("shows every result for a filter the URL names and the app does not know", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(`${conversationRunUrlOf(world, "completed")}?result=unknown`)

    await screen.findByRole("group", { name: "Filter the results" })
    expect(rowCount()).toBe(12)
  })

  it("is not found under another dataset", async () => {
    const world = buildEvalWorld()
    const { run } = required(
      world.conversationRuns.find((candidate) => candidate.run.status === "completed"),
      "a completed run",
    )
    server.use(...worldHandlers(world))
    renderApp(`${evaluationsUrlOf(world)}/${crypto.randomUUID()}/runs/${run.id}`)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })

  it("is not found for a run another agent of the project asked", async () => {
    const world = buildEvalWorld()
    const { run } = required(
      world.conversationRuns.find((candidate) => candidate.run.status === "completed"),
      "a completed run",
    )
    run.agentId = crypto.randomUUID()
    server.use(...worldHandlers(world))
    renderApp(`${evaluationsUrlOf(world)}/${run.evaluationConversationDatasetId}/runs/${run.id}`)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
    expect(screen.queryByRole("group", { name: "Filter the results" })).not.toBeInTheDocument()
  })

  it("asks a failed run its records again, and says so", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationRunUrlOf(world, "failed"))

    await userEvent.click(await screen.findByRole("button", { name: "More actions" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Retry" }))

    expect(await screen.findByText("The run started again.")).toBeInTheDocument()
  })

  it("deletes a run after a confirmation, then goes back to the runs of its dataset", async () => {
    const world = buildEvalWorld()
    const runCountBefore = world.conversationRuns.length
    server.use(...worldHandlers(world))
    const { router } = renderApp(conversationRunUrlOf(world, "completed"))

    await userEvent.click(await screen.findByRole("button", { name: "More actions" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
    const dialog = await screen.findByRole("alertdialog", { name: "Delete this run?" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

    await waitFor(() => expect(world.conversationRuns).toHaveLength(runCountBefore - 1))
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: "runs" }))
  })

  it("offers no delete for a run of a series, and leads to its series instead", async () => {
    const world = buildConversationRunSeriesWorld()
    const { series } = required(world.conversationRunSeries[0], "a series")
    const inSeries = required(
      world.conversationRuns.find((candidate) => candidate.run.status === "completed"),
      "a completed run",
    ).run
    inSeries.seriesId = series.id
    inSeries.seriesPosition = 1
    server.use(...worldHandlers(world))
    renderApp(conversationRunUrlOf(world, "completed"))

    expect(
      await screen.findByText(/^This run belongs to a series: /, { selector: "p" }),
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "delete the series" })).toHaveAttribute(
      "href",
      expect.stringContaining(`/series/${series.id}`),
    )
    // The run had errors: its « ⋯ » menu holds Retry, and no Delete.
    await userEvent.click(screen.getByRole("button", { name: "More actions" }))
    expect(await screen.findByRole("menuitem", { name: "Retry" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "Delete" })).not.toBeInTheDocument()
  })

  /** A world whose first completed run has a record with a trace, and what opens that record. */
  const buildWorldWithTrace = () => {
    const world = buildEvalWorld()
    const { records } = required(
      world.conversationRuns.find((candidate) => candidate.run.status === "completed"),
      "a completed run",
    )
    const record = required(records[0], "a record of the run")
    record.traceUrl = "https://traces.example.org/sessions/sample"
    const openRecord = async () => {
      await userEvent.click(
        await screen.findByRole("button", { name: `Open the result of: ${record.input}` }),
      )
      return screen.findByRole("dialog", { name: "Result" })
    }
    return { world, openRecord }
  }

  it("links to the trace of an answer for who may read traces", async () => {
    const { world, openRecord } = buildWorldWithTrace()
    server.use(...worldHandlers(world, buildMe({ globalPermissions: [TRACE_READ_PERMISSION] })))
    renderApp(conversationRunUrlOf(world, "completed"))

    const link = await within(await openRecord()).findByRole("link", { name: /Open the trace/ })
    expect(link).toHaveAttribute("href", "https://traces.example.org/sessions/sample")
  })

  it("shows no link to the trace for the others", async () => {
    const { world, openRecord } = buildWorldWithTrace()
    server.use(...worldHandlers(world))
    renderApp(conversationRunUrlOf(world, "completed"))

    const sheet = await openRecord()
    expect(within(sheet).queryByRole("link", { name: /Open the trace/ })).not.toBeInTheDocument()
  })
})

describe("a conversation run's description", () => {
  const DESCRIPTION = "Checks the answers on the yearly plans after the new pricing page."

  /** The run of the world that has a description, and the one under way, which has none. */
  const runsOf = (world: ReturnType<typeof buildEvalWorld>) => ({
    described: required(
      world.conversationRuns.find((candidate) => candidate.run.description !== null),
      "a run with a description",
    ).run,
    undescribed: required(
      world.conversationRuns.find((candidate) => candidate.run.status === "running"),
      "a run under way",
    ).run,
  })

  it("shows the description, then changes it", async () => {
    const world = buildEvalWorld()
    const { described } = runsOf(world)
    server.use(...worldHandlers(world))
    renderApp(conversationRunUrlOf(world, "completed"))

    expect(await screen.findByText(DESCRIPTION)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Edit the description" }))
    const field = screen.getByRole("textbox", { name: "Description (optional)" })
    expect(field).toHaveValue(DESCRIPTION)
    await userEvent.clear(field)
    await userEvent.type(field, "  The yearly plans keep their score  ")
    await userEvent.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("The description is saved.")).toBeInTheDocument()
    expect(await screen.findByText("The yearly plans keep their score")).toBeInTheDocument()
    expect(described.description).toBe("The yearly plans keep their score")
    // The focus is back on the button that opened the form.
    expect(screen.getByRole("button", { name: "Edit the description" })).toHaveFocus()
  })

  it("shows the changed description in the runs of the dataset", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationRunUrlOf(world, "completed"))

    await userEvent.click(await screen.findByRole("button", { name: "Edit the description" }))
    const field = screen.getByRole("textbox", { name: "Description (optional)" })
    await userEvent.clear(field)
    await userEvent.type(field, "The yearly plans keep their score")
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    await screen.findByText("The description is saved.")
    await userEvent.click(screen.getByRole("link", { name: "Runs" }))
    await userEvent.click(await screen.findByRole("tab", { name: /^Completed/ }))

    expect(await screen.findByRole("columnheader", { name: "Description" })).toBeInTheDocument()
    expect(await screen.findByText("The yearly plans keep their score")).toBeInTheDocument()
  })

  it("clears the description with an empty text", async () => {
    const world = buildEvalWorld()
    const { described } = runsOf(world)
    server.use(...worldHandlers(world))
    renderApp(conversationRunUrlOf(world, "completed"))

    await userEvent.click(await screen.findByRole("button", { name: "Edit the description" }))
    await userEvent.clear(screen.getByRole("textbox", { name: "Description (optional)" }))
    await userEvent.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByRole("button", { name: "Add a description" })).toHaveFocus()
    expect(described.description).toBeNull()
  })

  it("leaves the description as it was when the person cancels", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationRunUrlOf(world, "completed"))

    await userEvent.click(await screen.findByRole("button", { name: "Edit the description" }))
    await userEvent.type(screen.getByRole("textbox", { name: "Description (optional)" }), " More")
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }))

    expect(screen.getByText(DESCRIPTION)).toBeInTheDocument()
    expect(screen.queryByRole("textbox", { name: "Description (optional)" })).toBeNull()
  })

  it("adds a description to a run that has none", async () => {
    const world = buildEvalWorld()
    const { undescribed } = runsOf(world)
    server.use(...worldHandlers(world))
    renderApp(conversationRunUrlOf(world, "running"))

    await userEvent.click(await screen.findByRole("button", { name: "Add a description" }))
    await userEvent.type(
      screen.getByRole("textbox", { name: "Description (optional)" }),
      "Checks the shorter greeting",
    )
    await userEvent.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Checks the shorter greeting")).toBeInTheDocument()
    expect(undescribed.description).toBe("Checks the shorter greeting")
  })

  it("shows the description, and nothing to change it, to who may not change the run", async () => {
    const world = buildRunReaderWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationRunUrlOf(world, "completed"))

    expect(await screen.findByText(DESCRIPTION)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Edit the description" })).toBeNull()
  })
})

describe("the runs of a conversation dataset", () => {
  it("keeps the status whose runs show in the URL", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(
      `${conversationDatasetUrlOf(world, "Pricing questions")}?tab=runs&status=completed`,
    )

    // The URL names the status: its sub-tab is the one that shows.
    const completed = await screen.findByRole("tab", { name: "Completed (2)" })
    expect(completed).toHaveAttribute("aria-selected", "true")

    await userEvent.click(screen.getByRole("tab", { name: "Failed (1)" }))
    await waitFor(() => expect(router.state.location.search).toMatchObject({ status: "failed" }))
  })

  it("shows the description of each run", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?tab=runs&status=completed`)

    expect(await screen.findByRole("columnheader", { name: "Description" })).toBeInTheDocument()
    expect(
      screen.getByText("Checks the answers on the yearly plans after the new pricing page."),
    ).toBeInTheDocument()
  })
})

describe("the runs of a conversation dataset", () => {
  it("shows the place of a run in its series, and none for a run alone", async () => {
    const world = buildConversationRunSeriesWorld()
    const { series } = required(world.conversationRunSeries[0], "a series")
    series.repetitions = 5
    const completed = world.conversationRuns.filter(
      (candidate) => candidate.run.status === "completed",
    )
    const inSeries = required(completed[0], "a completed run").run
    inSeries.seriesId = series.id
    inSeries.seriesPosition = 2
    server.use(...worldHandlers(world))
    renderApp(
      `${conversationRunUrlOf(world, "completed").replace(/\/runs\/.*$/, "")}?tab=runs&status=completed`,
    )

    const badge = await screen.findByRole("link", { name: "2/5" })
    expect(badge).toHaveAttribute("href", expect.stringContaining(`/series/${series.id}`))
    expect(screen.getByRole("columnheader", { name: "Series" })).toBeInTheDocument()
    // Every other run of the table stands alone.
    expect(screen.getAllByRole("link", { name: /^\d+\/\d+$/ })).toHaveLength(1)
  })

  it("shows no Series column when no run of the table belongs to a series", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(
      `${conversationRunUrlOf(world, "completed").replace(/\/runs\/.*$/, "")}?tab=runs&status=completed`,
    )

    expect(await screen.findByRole("columnheader", { name: "Started" })).toBeInTheDocument()
    expect(screen.queryByRole("columnheader", { name: "Series" })).not.toBeInTheDocument()
  })

  it("offers no delete for a run of a series in its row", async () => {
    const world = buildConversationRunSeriesWorld()
    const { series } = required(world.conversationRunSeries[0], "a series")
    const inSeries = required(
      world.conversationRuns.find((candidate) => candidate.run.status === "completed"),
      "a completed run",
    ).run
    inSeries.seriesId = series.id
    inSeries.seriesPosition = 2
    server.use(...worldHandlers(world))
    renderApp(
      `${conversationRunUrlOf(world, "completed").replace(/\/runs\/.*$/, "")}?tab=runs&status=completed`,
    )

    const badge = await screen.findByRole("link", { name: "2/3" })
    const seriesRow = required(badge.closest("tr"), "the row of the run of the series")
    expect(
      within(seriesRow).queryByRole("button", { name: /^More actions on the run/ }),
    ).not.toBeInTheDocument()
    // A run alone keeps its Delete.
    expect(screen.getAllByRole("button", { name: /^More actions on the run/ }).length).toBe(
      rowCount() - 1,
    )
  })

  it("shows the position alone while the series is not in the project's list", async () => {
    const world = buildConversationRunSeriesWorld()
    const { series } = required(world.conversationRunSeries[0], "a series")
    const inSeries = required(
      world.conversationRuns.find((candidate) => candidate.run.status === "completed"),
      "a completed run",
    ).run
    inSeries.seriesId = series.id
    inSeries.seriesPosition = 2
    world.conversationRunSeries.length = 0
    server.use(...worldHandlers(world))
    renderApp(
      `${conversationRunUrlOf(world, "completed").replace(/\/runs\/.*$/, "")}?tab=runs&status=completed`,
    )

    expect(await screen.findByRole("link", { name: "2" })).toHaveAttribute(
      "href",
      expect.stringContaining(`/series/${series.id}`),
    )
  })
})
