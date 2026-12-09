import { EVAL_REPEATED_RUNS_FEATURE_FLAG } from "@bayes-platform/eval-contracts"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { conversationDatasetUrlOf, extractionDatasetUrlOf } from "@/test/eval-urls"
import {
  buildDatasetSubsetsWorld,
  buildEvalWorld,
  buildExtractionWorld,
  type EvalWorld,
} from "@/test/factories/eval-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"

/** The project of the world may repeat an evaluation. */
const withRepeatedRuns = (world: EvalWorld) => {
  for (const project of world.projects) project.featureFlags.push(EVAL_REPEATED_RUNS_FEATURE_FLAG)
  return world
}

const repetitionsField = () => screen.getByRole("spinbutton", { name: "Repetitions" })

describe("the panel that starts a conversation evaluation", () => {
  it("has no repetitions when the project cannot repeat an evaluation, and starts one run", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?run=true`)

    await screen.findByRole("complementary", { name: "Run an evaluation" })
    expect(screen.queryByRole("spinbutton", { name: "Repetitions" })).not.toBeInTheDocument()
    const runsBefore = world.conversationRuns.length

    await userEvent.click(screen.getByRole("button", { name: "Run" }))

    expect(await screen.findByRole("button", { name: "Cancel the run" })).toBeInTheDocument()
    expect(world.conversationRuns).toHaveLength(runsBefore + 1)
    expect(world.conversationRunSeries).toHaveLength(0)
  })

  it("starts one run for 1 repetition, and a series, then its page, for 3", async () => {
    const world = withRepeatedRuns(buildEvalWorld())
    server.use(...worldHandlers(world))
    const { router } = renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?run=true`)

    await screen.findByRole("complementary", { name: "Run an evaluation" })
    expect(
      screen.getByText("Runs the same evaluation several times to see how stable the agent is."),
    ).toBeInTheDocument()
    expect(repetitionsField()).toHaveValue(1)

    await userEvent.clear(repetitionsField())
    await userEvent.type(repetitionsField(), "3")
    await userEvent.click(screen.getByRole("button", { name: "Run" }))

    expect(await screen.findByText("The series started.")).toBeInTheDocument()
    const series = required(world.conversationRunSeries[0], "the series that started").series
    expect(series.repetitions).toBe(3)
    expect(series.recordLimit).toBeNull()
    expect(router.state.location.pathname).toMatch(new RegExp(`/series/${series.id}$`))
  })

  it("starts a series of the subset that shows alone, and names it on its page", async () => {
    const world = withRepeatedRuns(buildDatasetSubsetsWorld())
    const pricing = required(
      world.conversationDatasets.find((entry) => entry.dataset.name === "Pricing questions"),
      "the pricing dataset",
    )
    const plans = required(
      pricing.subsets.find((subset) => subset.name === "Plans"),
      "the subset Plans",
    )
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${plans.id}&run=true`)

    expect(await screen.findByRole("combobox", { name: "Subset" })).toHaveValue(plans.id)
    await userEvent.clear(repetitionsField())
    await userEvent.type(repetitionsField(), "2")
    await userEvent.click(screen.getByRole("button", { name: "Run" }))

    expect(await screen.findByRole("heading", { name: "Series of 2 runs" })).toBeInTheDocument()
    const series = required(world.conversationRunSeries[0], "the series that started").series
    expect(series.subsetId).toBe(plans.id)
    expect(screen.getByText(/Pricing questions › Plans/)).toBeInTheDocument()
  })

  it("asks no more than 10 repetitions", async () => {
    const world = withRepeatedRuns(buildEvalWorld())
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?run=true`)

    await screen.findByRole("complementary", { name: "Run an evaluation" })
    await userEvent.clear(repetitionsField())
    await userEvent.type(repetitionsField(), "11")
    await userEvent.click(screen.getByRole("button", { name: "Run" }))

    expect(
      await screen.findByText("Give a whole number of repetitions, from 1 to 10."),
    ).toBeInTheDocument()
    expect(world.conversationRunSeries).toHaveLength(0)
  })
})

describe("the panel that starts an extraction evaluation", () => {
  it("starts a series of the records it is limited to, then opens its page", async () => {
    const world = withRepeatedRuns(buildExtractionWorld())
    const [dataset] = world.extractionDatasets
    server.use(...worldHandlers(world))
    const { router } = renderApp(
      `${extractionDatasetUrlOf(world, required(dataset, "a dataset").dataset.name)}?run=true`,
    )

    const panel = await screen.findByRole("complementary", { name: "Run an evaluation" })
    await userEvent.clear(within(panel).getByRole("spinbutton", { name: "Repetitions" }))
    await userEvent.type(within(panel).getByRole("spinbutton", { name: "Repetitions" }), "2")
    await userEvent.selectOptions(
      within(panel).getByRole("combobox", { name: /^How the run reads the field summary/ }),
      "fyi",
    )
    await userEvent.click(within(panel).getByRole("button", { name: "Run" }))

    expect(await screen.findByText("The series started.")).toBeInTheDocument()
    const series = required(world.extractionRunSeries[0], "the series that started").series
    expect(series.repetitions).toBe(2)
    expect(router.state.location.pathname).toMatch(new RegExp(`/series/${series.id}$`))
  })
})
