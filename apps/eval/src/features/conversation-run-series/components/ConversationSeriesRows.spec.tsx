import type { ConversationRunSeriesRowDto } from "@bayes-platform/eval-contracts"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { renderWithI18n } from "@/test/render-with-i18n"
import { required } from "@/test/required"
import { ConversationSeriesRows } from "./ConversationSeriesRows"

const RUN_IDS = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]

/** A record of a series, with the score each of three runs gave it. */
const rowOf = (input: string, scores: number[]): ConversationRunSeriesRowDto => {
  const spread = Math.max(...scores) - Math.min(...scores)
  return {
    key: crypto.randomUUID(),
    evaluationConversationDatasetRecordId: crypto.randomUUID(),
    input,
    expectedOutput: "The expected answer.",
    scores: scores.map((score, index) => ({
      runId: required(RUN_IDS[index], "a run id"),
      position: index + 1,
      status: "graded",
      score,
    })),
    median: [...scores].sort((first, second) => first - second)[1] ?? null,
    spread,
    errors: 0,
    isStable: spread === 0,
  }
}

const renderRows = (rows: ConversationRunSeriesRowDto[], onOpen = vi.fn()) => {
  renderWithI18n(
    <ConversationSeriesRows
      rows={rows}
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

describe("ConversationSeriesRows", () => {
  it("shows a column per run, the median and the spread, with a warning when it varies", () => {
    renderRows([rowOf("Which plan fits a team?", [5, 2, 4]), rowOf("Is there a trial?", [5, 5, 5])])

    for (const header of ["Run 1", "Run 2", "Run 3", "Median", "Spread", "Stability"]) {
      expect(screen.getByRole("columnheader", { name: header })).toBeInTheDocument()
    }
    const [, varying, stable] = screen.getAllByRole("row")
    const varyingRow = within(required(varying, "the row that varies"))
    expect(varyingRow.getByText("2 / 5")).toBeInTheDocument()
    // The third run's score, and the median of the three.
    expect(varyingRow.getAllByText("4 / 5")).toHaveLength(2)
    // The spread of 3, in red with its warning; the stable row shows none.
    const spread = varyingRow.getByText("3")
    expect(spread).toHaveClass("text-destructive")
    expect(spread.querySelector("svg")).not.toBeNull()
    expect(varyingRow.queryByText("Stable")).not.toBeInTheDocument()
    const stableRow = within(required(stable, "the stable row"))
    expect(stableRow.getByText("Stable")).toBeInTheDocument()
    expect(stableRow.getByText("0")).not.toHaveClass("text-destructive")
  })

  it("opens a record from its row, or from its input for the keyboard", async () => {
    const row = rowOf("Which plan fits a team?", [5, 2, 4])
    const onOpen = renderRows([row])

    await userEvent.click(
      screen.getByRole("button", { name: "Open the record: Which plan fits a team?" }),
    )
    expect(onOpen).toHaveBeenCalledWith(row.key)
    expect(onOpen).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByText("2 / 5"))
    expect(onOpen).toHaveBeenCalledTimes(2)
  })

  it("says when the series has no record yet", () => {
    renderRows([])

    expect(screen.getByText("This series has no record yet.")).toBeInTheDocument()
  })
})
