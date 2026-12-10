import {
  EvalConversationRunSeriesRoutes,
  EvalExtractionRunSeriesRoutes,
} from "@bayes-platform/eval-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import {
  conversationRunSeriesUrlOf,
  evaluationsUrlOf,
  extractionRunSeriesUrlOf,
} from "@/test/eval-urls"
import {
  buildConversationRunSeriesWorld,
  buildExtractionRunSeriesWorld,
} from "@/test/factories/eval-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"

/** The rows of the table on screen, without its header. */
const bodyRows = () => screen.getAllByRole("row").slice(1)

/** The value of a figure of the page, by its label. */
const figureOf = (label: string) =>
  // The figures come before the table, whose headers may say the same.
  required(screen.getAllByText(label)[0]?.parentElement, `the figure ${label}`)

describe("a conversation run series' page", () => {
  it("shows the figures of its runs and its records, the unstable one first", async () => {
    const world = buildConversationRunSeriesWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationRunSeriesUrlOf(world))

    expect(await screen.findByRole("heading", { name: "Series of 3 runs" })).toBeInTheDocument()
    // The runs scored 5, 3.5 and 4.5 on average.
    expect(within(figureOf("Median")).getByText("4.5 / 5")).toBeInTheDocument()
    expect(within(figureOf("Average")).getByText("4.3 / 5")).toBeInTheDocument()
    expect(screen.getByText("Stable records: 1 of 2")).toBeInTheDocument()
    expect(screen.getByText("3 of 3 runs completed")).toBeInTheDocument()

    for (const header of ["Run 1", "Run 2", "Run 3", "Median", "Spread"]) {
      expect(screen.getByRole("columnheader", { name: header })).toBeInTheDocument()
    }
    const [unstable, stable] = bodyRows()
    expect(within(required(unstable, "a first row")).getByText("Can we switch plan later?"))
    expect(within(required(unstable, "a first row")).queryByText("Stable")).not.toBeInTheDocument()
    expect(within(required(unstable, "a first row")).getByText("2 / 5")).toBeInTheDocument()
    expect(within(required(stable, "a second row")).getByText("Stable")).toBeInTheDocument()
  })

  it("lists its runs, each with where it stands and its average score, and opens one", async () => {
    const world = buildConversationRunSeriesWorld({ completedRuns: 2 })
    const { series } = required(world.conversationRunSeries[0], "a series")
    server.use(...worldHandlers(world))
    renderApp(conversationRunSeriesUrlOf(world))

    const runs = await screen.findByRole("region", { name: "Runs" })
    const items = within(runs).getAllByRole("listitem")
    expect(items.map((item) => within(item).getByRole("link").textContent)).toEqual([
      "Run 1",
      "Run 2",
      "Run 3",
    ])
    expect(within(required(items[0], "the first run")).getByText("Completed")).toBeInTheDocument()
    expect(within(required(items[0], "the first run")).getByText("5 / 5")).toBeInTheDocument()
    expect(within(required(items[1], "the second run")).getByText("3.5 / 5")).toBeInTheDocument()
    expect(within(required(items[2], "the third run")).getByText("Running")).toBeInTheDocument()
    expect(within(required(items[2], "the third run")).getByText("–")).toBeInTheDocument()
    const firstRunId = required(series.runs[0], "the first run").id
    expect(within(runs).getByRole("link", { name: "Run 1" })).toHaveAttribute(
      "href",
      expect.stringContaining(`/${series.evaluationConversationDatasetId}/runs/${firstRunId}`),
    )
  })

  it("shows the description of the series", async () => {
    const world = buildConversationRunSeriesWorld()
    const { series } = required(world.conversationRunSeries[0], "a series")
    series.description = "Checks the answers after the pricing change"
    server.use(...worldHandlers(world))
    renderApp(conversationRunSeriesUrlOf(world))

    expect(
      await screen.findByText("Checks the answers after the pricing change"),
    ).toBeInTheDocument()
  })

  it("opens a record with the answer of each run, in the order of the runs", async () => {
    const world = buildConversationRunSeriesWorld()
    const record = required(world.conversationRunSeries[0]?.rows?.[0], "an unstable row")
    server.use(...worldHandlers(world))
    const { router } = renderApp(conversationRunSeriesUrlOf(world))

    await userEvent.click(
      await screen.findByRole("button", { name: "Open the record: Can we switch plan later?" }),
    )

    const sheet = await screen.findByRole("dialog", { name: "Record" })
    const answers = await within(sheet).findAllByText(/^Answer of run/)
    expect(answers.map((answer) => answer.textContent)).toEqual([
      "Answer of run 1: Yes, at any time, from the billing page.",
      "Answer of run 2: You can change it, but only once a year.",
      "Answer of run 3: Yes, you can switch plan from the billing page.",
    ])
    await waitFor(() => expect(router.state.location.search).toMatchObject({ record: record.key }))
  })

  it("says which run did not ask the record", async () => {
    const world = buildConversationRunSeriesWorld()
    const entry = required(world.conversationRunSeries[0], "a series")
    const [row] = entry.rows ?? []
    const lastRun = required(
      entry.records?.find((candidate) => candidate.key === row?.key)?.runs[2],
      "the last run of the first row",
    )
    lastRun.record = null
    server.use(...worldHandlers(world))
    renderApp(`${conversationRunSeriesUrlOf(world)}?record=${row?.key}`)

    const sheet = await screen.findByRole("dialog", { name: "Record" })
    expect(await within(sheet).findByText("Not asked in this run")).toBeInTheDocument()
    expect(within(sheet).getAllByText(/^Answer of run/)).toHaveLength(2)
  })

  it("says that a run still under way has not answered the record yet", async () => {
    const world = buildConversationRunSeriesWorld({ completedRuns: 2 })
    const entry = required(world.conversationRunSeries[0], "a series")
    const [row] = entry.rows ?? []
    const lastRun = required(
      entry.records?.find((candidate) => candidate.key === row?.key)?.runs[2],
      "the last run of the first row",
    )
    lastRun.record = null
    server.use(...worldHandlers(world))
    renderApp(`${conversationRunSeriesUrlOf(world)}?record=${row?.key}`)

    const sheet = await screen.findByRole("dialog", { name: "Record" })
    expect(await within(sheet).findByText("Not answered yet")).toBeInTheDocument()
    expect(within(sheet).queryByText("Not asked in this run")).not.toBeInTheDocument()
  })

  it("shows in the sheet that a record could not load, and keeps the page", async () => {
    const world = buildConversationRunSeriesWorld()
    const [row] = world.conversationRunSeries[0]?.rows ?? []
    server.use(...worldHandlers(world))
    server.use(mockRoute(EvalConversationRunSeriesRoutes.getRecord, () => apiError(500)))
    renderApp(`${conversationRunSeriesUrlOf(world)}?record=${row?.key}`)

    const sheet = await screen.findByRole("dialog", { name: "Record" })
    expect(await within(sheet).findByText("This record could not load.")).toBeInTheDocument()
    expect(within(sheet).getByRole("button", { name: "Try again" })).toBeInTheDocument()
    // The page stays behind the sheet, which hides it from the accessibility tree.
    expect(
      screen.getByRole("heading", { name: "Series of 3 runs", hidden: true }),
    ).toBeInTheDocument()
  })

  it("says when too few runs are over to measure the stability", async () => {
    const world = buildConversationRunSeriesWorld({ completedRuns: 1 })
    server.use(...worldHandlers(world))
    renderApp(conversationRunSeriesUrlOf(world))

    expect(
      await screen.findByText("Not enough completed runs to measure stability"),
    ).toBeInTheDocument()
    expect(screen.getByText("1 of 3 runs completed")).toBeInTheDocument()
    expect(screen.queryByText(/^Stable records/)).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Cancel the series" })).toBeInTheDocument()
  })

  it("reads its figures and its records one last time once the series ends", async () => {
    const world = buildConversationRunSeriesWorld({ completedRuns: 1 })
    const entry = required(world.conversationRunSeries[0], "a series")
    server.use(...worldHandlers(world))
    renderApp(conversationRunSeriesUrlOf(world))
    expect(await screen.findByText("1 of 3 runs completed")).toBeInTheDocument()

    // The last runs end: the series, its figures and its records as the API now gives them.
    const ended = buildConversationRunSeriesWorld().conversationRunSeries[0]
    entry.series.status = "completed"
    entry.series.runs = entry.series.runs.map((run) => ({ ...run, status: "completed" }))
    entry.rows = ended?.rows
    entry.figures = ended?.figures

    // The series is read again every 3 seconds.
    expect(
      await screen.findByText("3 of 3 runs completed", undefined, { timeout: 5000 }),
    ).toBeInTheDocument()
    expect(await screen.findByText("Stable records: 1 of 2")).toBeInTheDocument()
    expect(within(figureOf("Median")).getByText("4.5 / 5")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Cancel the series" })).not.toBeInTheDocument()
  }, 10_000)

  it("goes to another page of its records with its figures in view", async () => {
    const world = buildConversationRunSeriesWorld()
    const entry = required(world.conversationRunSeries[0], "a series")
    const [row] = entry.rows ?? []
    const first = required(row, "a row")
    entry.rows = Array.from({ length: 60 }, (_unused, index) => ({
      ...first,
      key: crypto.randomUUID(),
      input: `Question ${index + 1}`,
    }))
    server.use(...worldHandlers(world))
    const { router } = renderApp(conversationRunSeriesUrlOf(world))

    expect(await screen.findByText("Rows 1–50 of 60")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Next page" }))

    // The page stays: its title and its figures, while the next records arrive.
    expect(screen.getByRole("heading", { name: "Series of 3 runs" })).toBeInTheDocument()
    expect(await screen.findByText("Rows 51–60 of 60")).toBeInTheDocument()
    expect(screen.getByText("Question 51")).toBeInTheDocument()
    expect(within(figureOf("Median")).getByText("4.5 / 5")).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.search).toMatchObject({ page: 1 }))
  })

  it("cancels a series under way after a confirmation", async () => {
    const world = buildConversationRunSeriesWorld({ completedRuns: 1 })
    server.use(...worldHandlers(world))
    renderApp(conversationRunSeriesUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "Cancel the series" }))
    const dialog = await screen.findByRole("alertdialog", { name: "Cancel this series?" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel the series" }))

    expect(await screen.findByText("The series was cancelled.")).toBeInTheDocument()
    expect(world.conversationRunSeries[0]?.series.status).toBe("cancelled")
  })

  it("deletes the series after a confirmation, then goes back to the runs of its dataset", async () => {
    const world = buildConversationRunSeriesWorld()
    server.use(...worldHandlers(world))
    const { router } = renderApp(conversationRunSeriesUrlOf(world))

    await userEvent.click(await screen.findByRole("button", { name: "More actions" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
    const dialog = await screen.findByRole("alertdialog", { name: "Delete this series?" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

    await waitFor(() => expect(world.conversationRunSeries).toHaveLength(0))
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: "runs" }))
  })

  it("is not found for a series the API does not know", async () => {
    const world = buildConversationRunSeriesWorld()
    const { series } = required(world.conversationRunSeries[0], "a series")
    server.use(...worldHandlers(world))
    renderApp(
      `${evaluationsUrlOf(world)}/${series.evaluationConversationDatasetId}/series/${crypto.randomUUID()}`,
    )

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })

  it("is not found under another dataset", async () => {
    const world = buildConversationRunSeriesWorld()
    const { series } = required(world.conversationRunSeries[0], "a series")
    server.use(...worldHandlers(world))
    renderApp(`${evaluationsUrlOf(world)}/${crypto.randomUUID()}/series/${series.id}`)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })
})

describe("an extraction run series' page", () => {
  it("shows where each record stands in each run, and the fields whose value varies", async () => {
    const world = buildExtractionRunSeriesWorld()
    server.use(...worldHandlers(world))
    renderApp(extractionRunSeriesUrlOf(world))

    expect(await screen.findByRole("heading", { name: "Series of 3 runs" })).toBeInTheDocument()
    expect(screen.getByText("Stable records: 1 of 3")).toBeInTheDocument()
    // The record that failed in the last run, then the one whose category varies.
    const [failed, varying, stable] = bodyRows()
    expect(within(required(failed, "a first row")).getByText("Error")).toBeInTheDocument()
    expect(within(required(varying, "a second row")).getByText("category")).toBeInTheDocument()
    expect(within(required(varying, "a second row")).getByText("1 / 3")).toBeInTheDocument()
    expect(within(required(stable, "a third row")).getByText("Stable")).toBeInTheDocument()
  })

  it("lists its runs, each with its perfect matches", async () => {
    const world = buildExtractionRunSeriesWorld()
    const { series } = required(world.extractionRunSeries[0], "a series")
    server.use(...worldHandlers(world))
    renderApp(extractionRunSeriesUrlOf(world))

    const runs = await screen.findByRole("region", { name: "Runs" })
    const items = within(runs).getAllByRole("listitem")
    expect(items).toHaveLength(3)
    series.runs.forEach((run, index) => {
      const item = required(items[index], `the run ${run.position}`)
      const perfectMatches = run.summary?.perfectMatches
      const total = run.summary?.total
      expect(within(item).getByRole("link", { name: `Run ${run.position}` })).toBeInTheDocument()
      expect(
        within(item).getByText(`${perfectMatches} / ${total} perfect matches`),
      ).toBeInTheDocument()
    })
  })

  it("opens a record with the fields of each run, the mismatches marked", async () => {
    const world = buildExtractionRunSeriesWorld()
    server.use(...worldHandlers(world))
    renderApp(extractionRunSeriesUrlOf(world))

    const [, varying] = await screen.findAllByRole("button", { name: /^Open the record: / })
    await userEvent.click(required(varying, "the row whose category varies"))

    const sheet = await screen.findByRole("dialog", { name: "Record" })
    expect(await within(sheet).findByRole("heading", { name: "Run 1" })).toBeInTheDocument()
    expect(within(sheet).getAllByText("Mismatch")).toHaveLength(2)
  })

  it("says that a run still under way has not answered the record yet", async () => {
    const world = buildExtractionRunSeriesWorld()
    const entry = required(world.extractionRunSeries[0], "a series")
    const [row] = entry.rows ?? []
    const lastRun = required(
      entry.records?.find((candidate) => candidate.key === row?.key)?.runs[2],
      "the last run of the first row",
    )
    lastRun.status = "running"
    lastRun.record = null
    server.use(...worldHandlers(world))
    renderApp(`${extractionRunSeriesUrlOf(world)}?record=${row?.key}`)

    const sheet = await screen.findByRole("dialog", { name: "Record" })
    expect(await within(sheet).findByText("Not answered yet")).toBeInTheDocument()
  })

  it("shows in the sheet that a record could not load, and keeps the page", async () => {
    const world = buildExtractionRunSeriesWorld()
    const [row] = world.extractionRunSeries[0]?.rows ?? []
    server.use(...worldHandlers(world))
    server.use(mockRoute(EvalExtractionRunSeriesRoutes.getRecord, () => apiError(500)))
    renderApp(`${extractionRunSeriesUrlOf(world)}?record=${row?.key}`)

    const sheet = await screen.findByRole("dialog", { name: "Record" })
    expect(await within(sheet).findByText("This record could not load.")).toBeInTheDocument()
    // The page stays behind the sheet, which hides it from the accessibility tree.
    expect(
      screen.getByRole("heading", { name: "Series of 3 runs", hidden: true }),
    ).toBeInTheDocument()
  })
})
