import { openInSidePanel, tabTitles } from "@bayes-platform/app-ui/testing/side-panel"
import {
  StudioAgentSessionsRoutes,
  StudioCsvExtractionsRoutes,
} from "@bayes-platform/studio-contracts"
import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { delay } from "msw"
import { describe, expect, it, onTestFinished, vi } from "vitest"
import { buildExtractionAgentWorld, type StudioWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { agentOf, extractionUrlsOf } from "@/test/studio-urls"

/** How often the page of a running CSV run polls it. */
const POLL_INTERVAL_IN_MILLISECONDS = 2000

/** A world with an extraction agent, served by the mocked API, which the test reads back. */
function serveExtractionWorld(): StudioWorld {
  const world = buildExtractionAgentWorld()
  server.use(...worldHandlers(world))
  return world
}

/** The world's run of `articles.csv`, which the test sets in another state before the page opens. */
function articlesRunOf(world: StudioWorld) {
  const [run] = world.csvExtractionRuns[agentOf(world).id] ?? []
  return required(run, "the CSV run of articles.csv")
}

/** Sets the run back to its start: running, with no row done yet. */
function restartRun(world: StudioWorld) {
  const run = articlesRunOf(world)
  run.status = "running"
  run.csvExportDocumentId = null
  for (const record of world.csvRecords[run.id] ?? []) {
    record.status = "running"
    record.agentRawOutput = null
  }
  return run
}

describe("an extraction of a CSV file", () => {
  it("shows its progress and its rows, a page at a time, and one row in full", async () => {
    const world = serveExtractionWorld()
    const { router } = renderApp(extractionUrlsOf(world).csvRunUrl("articles.csv"))

    expect(await screen.findByRole("heading", { name: "articles.csv" })).toBeInTheDocument()
    expect(screen.getByText("24 of 24 rows")).toBeInTheDocument()
    expect(screen.getByText("1 failed")).toBeInTheDocument()
    expect(screen.getByText("Rows 1–20 of 24")).toBeInTheDocument()
    expect(screen.getByText("The model did not answer in time.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Download the results" })).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Open row 2" }))
    const panel = await screen.findByRole("complementary", { name: "Row 2" })
    expect(within(panel).getByText("Agent's answers")).toBeInTheDocument()
    expect(within(panel).getByText("From the file")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Next page" }))
    expect(await screen.findByText("Rows 21–24 of 24")).toBeInTheDocument()
    expect(router.state.location.search).toEqual({ page: 1 })
  })

  it("shows another row in the same tab", async () => {
    const world = serveExtractionWorld()
    renderApp(extractionUrlsOf(world).csvRunUrl("articles.csv"))
    await userEvent.click(await screen.findByRole("button", { name: "Open row 2" }))
    await screen.findByRole("complementary", { name: "Row 2" })

    await userEvent.click(screen.getByRole("button", { name: "Open row 3" }))

    expect(await screen.findByRole("complementary", { name: "Row 3" })).toBeInTheDocument()
    expect(tabTitles()).toEqual(["Row 3"])
  })

  it("brings each row the person opens in front of the settings, with the focus", async () => {
    const world = serveExtractionWorld()
    renderApp(extractionUrlsOf(world).csvRunUrl("articles.csv"))
    await userEvent.click(await screen.findByRole("button", { name: "Open row 2" }))
    await openInSidePanel(/^Settings/)
    expect(screen.getByRole("tab", { name: "Settings" })).toHaveAttribute("aria-selected", "true")

    await userEvent.click(screen.getByRole("button", { name: "Open row 3" }))

    const tab = await screen.findByRole("tab", { name: "Row 3" })
    expect(tab).toHaveAttribute("aria-selected", "true")
    expect(tabTitles()).toEqual(["Row 3", "Settings"])
    await waitFor(() => expect(tab).toHaveFocus())
  })

  it("keeps the rows whose column holds a text, from the field under its header", async () => {
    const world = serveExtractionWorld()
    const { router } = renderApp(`${extractionUrlsOf(world).csvRunUrl("articles.csv")}?page=1`)
    expect(await screen.findByText("Rows 21–24 of 24")).toBeInTheDocument()
    const titleId = required(
      Object.values(world.csvColumns)
        .flat()
        .find((column) => column.name === "title"),
      "the title column",
    ).id

    // Whatever its case; the first page of what it keeps, and the URL keeps the filter.
    await userEvent.type(screen.getByRole("searchbox", { name: "Filter title" }), "DARK")

    expect(await screen.findByText("Rows 1–6 of 6")).toBeInTheDocument()
    expect(router.state.location.search).toEqual({ filters: { [`input_${titleId}`]: "DARK" } })
    // The filters add up, and say so when they keep no row.
    await userEvent.type(screen.getByRole("searchbox", { name: "Filter author" }), "nobody")
    expect(await screen.findByText("No row holds these texts.")).toBeInTheDocument()
    await userEvent.clear(screen.getByRole("searchbox", { name: "Filter author" }))
    expect(await screen.findByText("Rows 1–6 of 6")).toBeInTheDocument()
  })

  it("shows the filter of the URL in its field, after a step back in the browser too", async () => {
    const world = serveExtractionWorld()
    const { router } = renderApp(`${extractionUrlsOf(world).csvRunUrl("articles.csv")}?page=1`)
    expect(await screen.findByText("Rows 21–24 of 24")).toBeInTheDocument()
    const titleFilter = screen.getByRole("searchbox", { name: "Filter title" })

    await userEvent.type(titleFilter, "DARK")
    expect(await screen.findByText("Rows 1–6 of 6")).toBeInTheDocument()

    // Back to the page with no filter: the field empties with it.
    act(() => router.history.back())
    expect(await screen.findByText("Rows 21–24 of 24")).toBeInTheDocument()
    expect(screen.getByRole("searchbox", { name: "Filter title" })).toHaveValue("")
    // And forward again, to the filter.
    act(() => router.history.forward())
    expect(await screen.findByText("Rows 1–6 of 6")).toBeInTheDocument()
    expect(screen.getByRole("searchbox", { name: "Filter title" })).toHaveValue("DARK")
  })

  it("opens its first page when the page in the URL is not one", async () => {
    const world = serveExtractionWorld()
    const { router } = renderApp(`${extractionUrlsOf(world).csvRunUrl("articles.csv")}?page=-2`)

    expect(await screen.findByText("Rows 1–20 of 24")).toBeInTheDocument()
    expect(router.state.location.search).toEqual({})
  })

  it("adds the agent's answers to the table once the first rows are done", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const world = serveExtractionWorld()
    const run = restartRun(world)
    // The first poll finds the run as it started: no row done yet.
    server.use(
      mockRoute(StudioAgentSessionsRoutes.getCsvExtractionRuns, () => [run], { once: true }),
      mockRoute(StudioCsvExtractionsRoutes.getOne, () => run, { once: true }),
    )
    renderApp(extractionUrlsOf(world).csvRunUrl("articles.csv"))

    expect(await screen.findByText("From the file")).toBeInTheDocument()
    expect(screen.queryByText("Agent's answers")).not.toBeInTheDocument()

    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_IN_MILLISECONDS))

    expect(await screen.findByRole("columnheader", { name: "Agent's answers" })).toBeInTheDocument()
    expect(screen.getByRole("columnheader", { name: /^Topic/ })).toBeInTheDocument()
  })

  it("reads its rows once more when it ends, so that none stays in progress", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const world = serveExtractionWorld()
    const run = restartRun(world)
    // The run ends between two polls: the rows' poll reads them just before their end, and the
    // run's, answered a moment later, finds it over.
    server.use(
      mockRoute(StudioAgentSessionsRoutes.getCsvExtractionRuns, () => [run]),
      mockRoute(StudioCsvExtractionsRoutes.getOne, () => run, { once: true }),
      mockRoute(StudioCsvExtractionsRoutes.getOne, async () => {
        await delay(100)
        for (const record of world.csvRecords[run.id] ?? []) record.status = "success"
        run.status = "completed"
        return run
      }),
    )
    renderApp(extractionUrlsOf(world).csvRunUrl("articles.csv"))

    const rows = await screen.findByRole("table")
    expect(within(rows).getAllByRole("img", { name: "In progress" })).not.toHaveLength(0)
    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_IN_MILLISECONDS + 200))

    await waitFor(() =>
      expect(
        within(screen.getByRole("table")).queryAllByRole("img", { name: "In progress" }),
      ).toHaveLength(0),
    )
  })

  it("asks before it stops, then stops and keeps the rows done", async () => {
    const world = serveExtractionWorld()
    const run = restartRun(world)
    renderApp(extractionUrlsOf(world).csvRunUrl("articles.csv"))

    await userEvent.click(await screen.findByRole("button", { name: "Stop" }))

    // The click only asks: the run goes on until the person confirms.
    const dialog = await screen.findByRole("alertdialog", { name: "Stop this extraction?" })
    expect(
      within(dialog).getByText(
        "The rows already done stay in the results file. The other rows will not be extracted.",
      ),
    ).toBeInTheDocument()
    expect(run.status).toBe("running")

    await userEvent.click(within(dialog).getByRole("button", { name: "Stop" }))

    expect(await screen.findByText("The run stopped. The rows done stay.")).toBeInTheDocument()
    expect(run.status).toBe("cancelled")
    expect(await screen.findByRole("button", { name: "Download the results" })).toBeInTheDocument()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Stop" })).not.toBeInTheDocument()
  })

  it("goes on when the person cancels the confirmation of its stop", async () => {
    const world = serveExtractionWorld()
    const run = restartRun(world)
    renderApp(extractionUrlsOf(world).csvRunUrl("articles.csv"))

    await userEvent.click(await screen.findByRole("button", { name: "Stop" }))
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(run.status).toBe("running")
    expect(screen.queryByText("The run stopped. The rows done stay.")).not.toBeInTheDocument()

    // The Escape key cancels too, and the focus goes back to the button.
    await userEvent.click(screen.getByRole("button", { name: "Stop" }))
    await screen.findByRole("alertdialog")
    await userEvent.keyboard("{Escape}")

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(run.status).toBe("running")
    await waitFor(() => expect(screen.getByRole("button", { name: "Stop" })).toHaveFocus())
  })

  it("keeps the confirmation open, with the reason, when it could not stop", async () => {
    const world = serveExtractionWorld()
    restartRun(world)
    server.use(
      mockRoute(StudioCsvExtractionsRoutes.cancelOne, async () => {
        await delay(100)
        return apiError(500)
      }),
    )
    renderApp(extractionUrlsOf(world).csvRunUrl("articles.csv"))

    await userEvent.click(await screen.findByRole("button", { name: "Stop" }))
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Stop" }))

    // While the request is on its way, a second click cannot send another.
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Stop" })).toBeDisabled())

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "The run could not be stopped. Try again.",
    )
    expect(within(dialog).getByRole("button", { name: "Stop" })).toBeEnabled()
  })

  it("tries again the rows that failed, once it failed", async () => {
    const world = serveExtractionWorld()
    articlesRunOf(world).status = "failed"
    renderApp(extractionUrlsOf(world).csvRunUrl("articles.csv"))
    expect(await screen.findByText("1 failed")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Try again" }))

    // The agent answers the failed row this time.
    await waitFor(() =>
      expect(screen.queryByText("The model did not answer in time.")).not.toBeInTheDocument(),
    )
    expect(screen.queryByText("1 failed")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument()
  })

  it("is deleted after a confirmation, and leaves for a new extraction", async () => {
    const world = serveExtractionWorld()
    const { router } = renderApp(extractionUrlsOf(world).csvRunUrl("articles.csv"))

    await screen.findByRole("heading", { name: "articles.csv" })
    await userEvent.click(screen.getByRole("button", { name: "More actions" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

    expect(
      await screen.findByRole("heading", { name: "What should Document Reader read?" }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toMatch(/\/extraction$/)
    expect(screen.queryByRole("link", { name: "articles.csv" })).not.toBeInTheDocument()
  })

  it("is not found for a run of someone else", async () => {
    const world = serveExtractionWorld()
    renderApp(`${extractionUrlsOf(world).newExtractionUrl}/csv-runs/${crypto.randomUUID()}`)

    expect(await screen.findByText("Page not found")).toBeInTheDocument()
  })
})

describe("a failed extraction of a CSV file", () => {
  it("starts again, says so, and its rows refresh at once", async () => {
    const world = serveExtractionWorld()
    articlesRunOf(world).status = "failed"
    renderApp(extractionUrlsOf(world).csvRunUrl("articles.csv"))

    expect(await screen.findByText("The model did not answer in time.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))

    expect(await screen.findByText("The run started again.")).toBeInTheDocument()
    // Sooner than the next poll of the rows: the retry refreshed them.
    await waitFor(() =>
      expect(screen.queryByText("The model did not answer in time.")).not.toBeInTheDocument(),
    )
  })
})
