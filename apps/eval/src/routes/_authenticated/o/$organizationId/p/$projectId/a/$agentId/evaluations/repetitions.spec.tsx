import { EvalConversationSchedulesRoutes } from "@bayes-platform/eval-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { scheduleKeys } from "@/features/schedules"
import {
  conversationRunSeriesOfProjectKey,
  conversationRunsOfProjectKey,
  judgeInstructionsQueryKeyOf,
} from "@/lib/run-query-keys"
import { conversationDatasetUrlOf, extractionDatasetUrlOf } from "@/test/eval-urls"
import {
  buildDatasetSubsetsWorld,
  buildEvalWorld,
  buildExtractionWorld,
  withRepeatedRuns,
  withSchedules,
} from "@/test/factories/eval-world.factory"
import { buildScheduledConversationWorld } from "@/test/factories/scheduled-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"

const repetitionsField = () => screen.getByRole("spinbutton", { name: "Repetitions" })

describe("the panel that starts a conversation evaluation", () => {
  it("has no repetitions when the project cannot repeat an evaluation, and starts one run", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?run=true`)

    await screen.findByRole("complementary", { name: "Run an evaluation" })
    expect(screen.queryByRole("spinbutton", { name: "Repetitions" })).not.toBeInTheDocument()
    expect(screen.queryByLabelText("When to run")).not.toBeInTheDocument()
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
    expect(series.runs).toHaveLength(3)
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

describe("weekly evaluations", () => {
  it("offers a retry when schedules fail without blocking manual runs", async () => {
    const world = buildScheduledConversationWorld()
    server.use(
      mockRoute(EvalConversationSchedulesRoutes.getAll, () => apiError(500)),
      ...worldHandlers(world),
    )
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))
    expect(await screen.findByText("Could not load schedules.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Run evaluation" })).toBeInTheDocument()
    server.use(...worldHandlers(world))
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByText("Weekly accuracy")).toBeInTheDocument()
  })
  it("refreshes runs, series and judge choices when a schedule starts", async () => {
    const world = buildScheduledConversationWorld()
    server.use(...worldHandlers(world))
    const { queryClient } = renderApp(conversationDatasetUrlOf(world, "Pricing questions"))
    await screen.findByText("Weekly accuracy")
    const project = required(world.projects[0], "project")
    const params = { organizationId: project.organizationId, projectId: project.id }
    const invalidate = vi.spyOn(queryClient, "invalidateQueries")
    const entry = required(world.schedules[0], "schedule")
    entry.summary = { ...entry.summary, status: "launched", lastRunAt: Date.now() + 1000 }
    await queryClient.refetchQueries({ queryKey: scheduleKeys.ofProject(params, "conversation") })
    for (const key of [
      conversationRunsOfProjectKey,
      conversationRunSeriesOfProjectKey,
      judgeInstructionsQueryKeyOf,
    ]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: key(params) })
    }
  })
  it("distinguishes schedules at the same time and confirms deletion on the selected row", async () => {
    const world = withSchedules(buildDatasetSubsetsWorld())
    const pricing = required(
      world.conversationDatasets.find((entry) => entry.dataset.name === "Pricing questions"),
      "pricing",
    )
    const plans = required(
      pricing.subsets.find((entry) => entry.name === "Plans"),
      "plans",
    )
    const plansScheduleId = crypto.randomUUID()
    const allScheduleId = crypto.randomUUID()
    const shared = {
      agentId: required(world.agents[0], "agent").id,
      datasetId: pricing.dataset.id,
      weekday: 2,
      time: "20:00",
      timeZone: "Europe/Paris",
      repetitions: 1,
      nextRunAt: Date.now(),
      lastRunAt: Date.now() - 86400000,
      lastRevision: 3,
      judgeModel: "gpt-4o",
      keyMapping: [],
    }
    server.use(
      mockRoute(EvalConversationSchedulesRoutes.getAll, () => [
        {
          ...shared,
          id: plansScheduleId,
          description: "Plan quality",
          subsetId: plans.id,
          recordLimit: 2,
          judgeInstructions: "Check discounts",
          status: "unchanged" as const,
        },
        {
          ...shared,
          id: allScheduleId,
          description: "All questions",
          subsetId: null,
          recordLimit: null,
          judgeInstructions: "Check prices",
          status: "retrying" as const,
        },
      ]),
      ...worldHandlers(world),
    )
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))
    const first = within(await screen.findByRole("group", { name: "Plan quality" }))
    const second = within(screen.getByRole("group", { name: "All questions" }))
    expect(first.getByText(/Plans/)).toHaveTextContent("Record limit 2")
    expect(first.getByText(/V3/)).toBeInTheDocument()
    expect(first.getByText("Skipped because production is unchanged")).toBeInTheDocument()
    await userEvent.click(first.getByText("Judge instructions"))
    expect(first.getByText("Check discounts")).toBeVisible()
    expect(second.getByText(/Whole dataset/)).toBeInTheDocument()
    expect(second.getByText("Retry scheduled")).toBeInTheDocument()
    await userEvent.click(second.getByRole("button", { name: "Delete" }))
    expect(second.getByRole("button", { name: "Delete schedule" })).toBeInTheDocument()
    expect(first.getByRole("button", { name: "Delete" })).toBeInTheDocument()
  })
  it("schedules five runs without pinning a version or launching now, and can delete the schedule", async () => {
    const world = withSchedules(withRepeatedRuns(buildEvalWorld()))
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?run=true`)
    const when = await screen.findByRole("combobox", { name: "When to run" })
    await userEvent.selectOptions(when, "weekly")
    await userEvent.clear(repetitionsField())
    await userEvent.type(repetitionsField(), "5")
    await userEvent.click(screen.getByRole("button", { name: "Schedule" }))
    expect(await screen.findByText("Weekly schedules")).toBeInTheDocument()
    expect(world.schedules[0]?.input).toMatchObject({
      kind: "conversation",
      agentSettingsRevision: null,
      repetitions: 5,
      time: "20:00",
      weekday: 2,
    })
    expect(world.conversationRunSeries).toHaveLength(0)
    await userEvent.click(screen.getByRole("button", { name: "Delete" }))
    await userEvent.click(screen.getByRole("button", { name: "Delete schedule" }))
    await waitFor(() => expect(screen.queryByText("Weekly schedules")).not.toBeInTheDocument())
    expect(world.schedules).toHaveLength(0)
  })
  it("schedules one extraction without the repetitions flag", async () => {
    const world = withSchedules(buildExtractionWorld())
    server.use(...worldHandlers(world))
    renderApp(`${extractionDatasetUrlOf(world, "Support messages")}?run=true`)
    await userEvent.selectOptions(
      await screen.findByRole("combobox", { name: "When to run" }),
      "weekly",
    )
    await userEvent.selectOptions(screen.getByLabelText("Day"), "4")
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: /^How the run reads the field summary/ }),
      "fyi",
    )
    await userEvent.click(screen.getByRole("button", { name: "Schedule" }))
    expect(await screen.findByText("Weekly schedules")).toBeInTheDocument()
    expect(screen.getByText(/summary → Only shown/)).toBeInTheDocument()
    expect(world.schedules[0]?.input).toMatchObject({
      kind: "extraction",
      agentSettingsRevision: null,
      repetitions: 1,
      weekday: 4,
    })
  })
})
