import type { ExtractionRunSeriesRowDto } from "@bayes-platform/eval-contracts"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { renderWithI18n } from "@/test/render-with-i18n"
import { required } from "@/test/required"
import { ExtractionSeriesRows } from "./ExtractionSeriesRows"

const RUN_IDS = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]

/** A record of a series, with where it stands in each of three runs. */
const rowOf = (
  message: string,
  statuses: ("match" | "mismatch" | "error")[],
  varyingFields: string[] = [],
): ExtractionRunSeriesRowDto => ({
  key: crypto.randomUUID(),
  evaluationExtractionDatasetRecordId: crypto.randomUUID(),
  datasetRecordData: { message, source: "email", title: "A title" },
  results: statuses.map((status, index) => ({
    runId: required(RUN_IDS[index], "a run id"),
    position: index + 1,
    status,
  })),
  perfectMatches: statuses.filter((status) => status === "match").length,
  varyingFields,
  errors: statuses.filter((status) => status === "error").length,
  isStable: statuses.every((status) => status === statuses[0]) && varyingFields.length === 0,
})

const renderRows = (rows: ExtractionRunSeriesRowDto[], onOpen = vi.fn()) => {
  renderWithI18n(
    <ExtractionSeriesRows
      rows={rows}
      inputColumnIds={["message", "source"]}
      page={0}
      total={rows.length}
      onPageChange={() => {}}
      isLoading={false}
      isRefreshing={false}
      hasFailed={false}
      onRetry={() => {}}
      openKey={null}
      onOpen={onOpen}
    />,
  )
  return onOpen
}

describe("ExtractionSeriesRows", () => {
  it("shows each run's result, the perfect matches and the fields that vary", () => {
    renderRows([
      rowOf("The export does nothing.", ["match", "mismatch", "mismatch"], ["category", "title"]),
      rowOf("Charged twice this month.", ["match", "match", "match"]),
    ])

    for (const header of ["Run 1", "Run 2", "Run 3", "Perfect matches", "Varying fields"]) {
      expect(screen.getByRole("columnheader", { name: header })).toBeInTheDocument()
    }
    const [, varying, stable] = screen.getAllByRole("row")
    const varyingRow = within(required(varying, "the row that varies"))
    // Named by what the agent read, in the order of the input columns.
    expect(varyingRow.getByText("The export does nothing. · email")).toBeInTheDocument()
    expect(varyingRow.getAllByText("Mismatch")).toHaveLength(2)
    expect(varyingRow.getByText("1/3")).toBeInTheDocument()
    expect(varyingRow.getByText("category, title")).toBeInTheDocument()
    expect(varyingRow.queryByText("Stable")).not.toBeInTheDocument()
    const stableRow = within(required(stable, "the stable row"))
    expect(stableRow.getByText("3/3")).toBeInTheDocument()
    expect(stableRow.getByText("Stable")).toBeInTheDocument()
  })

  it("opens a record from its row", async () => {
    const row = rowOf("The export does nothing.", ["match", "match", "error"])
    const onOpen = renderRows([row])

    await userEvent.click(screen.getByText("2/3"))
    expect(onOpen).toHaveBeenCalledWith(row.key)
    await userEvent.click(
      screen.getByRole("button", { name: "Open the record: The export does nothing. · email" }),
    )
    expect(onOpen).toHaveBeenCalledTimes(2)
  })
})
