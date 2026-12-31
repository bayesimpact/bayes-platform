import {
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
  EvalAgentsRoutes,
  EvalConversationRunSeriesRoutes,
  EvalConversationRunsRoutes,
  EvalConversationSchedulesRoutes,
  EvalJudgeInstructionsRoutes,
} from "@bayes-platform/eval-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { fireEvent, userEvent, within } from "storybook/test"
import {
  conversationCompareUrlOf,
  conversationDatasetUrlOf,
  conversationRunSeriesUrlOf,
  conversationRunUrlOf,
  conversationSeriesRunUrlOf,
  evaluationsUrlOf,
} from "@/test/eval-urls"
import {
  buildCancelledRunWorld,
  buildConversationRunSeriesWorld,
  buildDatasetSubsetsWorld,
  buildEvalWorld,
  buildNoSavedJudgeInstructionWorld,
  buildRunReaderWorld,
  buildSavedJudgeInstructionWorld,
  buildSeveralProjectsWorld,
  type EvalWorld,
  withSchedules,
} from "@/test/factories/eval-world.factory"
import { buildConversationRunSeriesStability } from "@/test/factories/run-series.factory"
import { buildScheduledConversationWorld } from "@/test/factories/scheduled-world.factory"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { stabilityOf } from "@/test/msw/run-series-handlers"
import { evaluation } from "@/test/msw/story-api"
import { required } from "@/test/required"
import { evalMeta } from "./eval-meta"

/** The evaluations of a conversation agent, for who evaluates its project: its datasets. */
const meta = {
  title: "Evaluation/Conversation evaluations",
  ...evalMeta,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** The datasets of the agent's project: one with records, and an empty one. */
export const DatasetList: Story = {
  parameters: evaluation({ url: evaluationsUrlOf }),
}

/** A project with no dataset yet: the page leads to the first one. */
export const NoDataset: Story = {
  parameters: evaluation({
    world: buildSeveralProjectsWorld,
    url: (world) => evaluationsUrlOf(world, "Writing Helper"),
  }),
}

/** The dialog that names a new dataset, which the sidebar's New dataset opens from any page. */
export const NewDataset: Story = {
  parameters: evaluation({ url: (world) => `${evaluationsUrlOf(world)}?create=true` }),
}

/** A dataset: all its records, each with what to change it. */
export const Dataset: Story = {
  parameters: evaluation({ url: (world) => conversationDatasetUrlOf(world, "Pricing questions") }),
}

/** A dataset with no record yet. */
export const EmptyDataset: Story = {
  parameters: evaluation({
    url: (world) => conversationDatasetUrlOf(world, "Onboarding questions"),
  }),
}

/** The dialog that adds one record. */
export const AddRecord: Story = {
  parameters: evaluation({
    url: (world) => conversationDatasetUrlOf(world, "Onboarding questions"),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Add a record" }))
  },
}

/** Pasted lines, one of them with no expected output: the dialog names it and adds nothing. */
export const AddSeveralRecords: Story = {
  parameters: evaluation({
    url: (world) => conversationDatasetUrlOf(world, "Onboarding questions"),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Bulk add" }))
    const body = within(canvasElement.ownerDocument.body)
    // Pasted at once, as a person would: one change of the field, not a key at a time.
    fireEvent.change(await body.findByRole("textbox", { name: "Records" }), {
      target: {
        value: "How do I invite a colleague?, From Settings, then Team.\nWhere is the mobile app?",
      },
    })
  },
}

/** The dialog that names the copy of a dataset, opened from its page's « ⋯ » menu. */
export const DuplicateDataset: Story = {
  parameters: evaluation({ url: (world) => conversationDatasetUrlOf(world, "Pricing questions") }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "More actions" }))
    const body = within(canvasElement.ownerDocument.body)
    await userEvent.click(await body.findByRole("menuitem", { name: "Duplicate" }))
  },
}

/** The URL of the pricing dataset of a world with subsets, showing one of them. */
function subsetUrlOf(world: EvalWorld, subsetName: string, search = "") {
  const pricing = world.conversationDatasets.find(
    (entry) => entry.dataset.name === "Pricing questions",
  )
  const subset = pricing?.subsets.find((candidate) => candidate.name === subsetName)
  if (!subset) throw new Error(`The world has no subset ${subsetName}`)
  return `${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${subset.id}${search}`
}

/** A dataset with two subsets: all its records, each with its subset, and the choice of one. */
export const DatasetWithSubsets: Story = {
  parameters: evaluation({
    world: buildDatasetSubsetsWorld,
    url: (world) => conversationDatasetUrlOf(world, "Pricing questions"),
  }),
}

/** The records of one subset alone, with what renames or deletes it. */
export const DatasetSubset: Story = {
  parameters: evaluation({
    world: buildDatasetSubsetsWorld,
    url: (world) => subsetUrlOf(world, "Billing"),
  }),
}

/** The records of the dataset in no subset. */
export const RecordsInNoSubset: Story = {
  parameters: evaluation({
    world: buildDatasetSubsetsWorld,
    url: (world) => `${conversationDatasetUrlOf(world, "Pricing questions")}?subset=none`,
  }),
}

/** A subset with no record yet. */
export const EmptySubset: Story = {
  parameters: evaluation({
    world: buildDatasetSubsetsWorld,
    url: (world) => subsetUrlOf(world, "Refunds"),
  }),
}

/** The dialog that adds a record, to the subset that shows by default. */
export const AddRecordToSubset: Story = {
  parameters: DatasetSubset.parameters,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Add a record" }))
  },
}

/** The dialog that names a new subset of a dataset. */
export const NewSubset: Story = {
  parameters: evaluation({ url: (world) => conversationDatasetUrlOf(world, "Pricing questions") }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "New subset" }))
  },
}

/**
 * The confirmation before a subset goes with its runs, which asks what becomes of its records: they
 * stay in no subset, move to another one, or go with it.
 */
export const DeleteSubset: Story = {
  parameters: DatasetSubset.parameters,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "More actions on the subset" }))
    const body = within(canvasElement.ownerDocument.body)
    await userEvent.click(await body.findByRole("menuitem", { name: "Delete" }))
  },
}

/**
 * Records of two subsets and of none, picked in the table: the bar above it moves them to another
 * subset, or takes them out of theirs.
 */
export const MoveRecordsToSubset: Story = {
  parameters: DatasetWithSubsets.parameters,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    for (const rowNumber of [1, 6, 11]) {
      await userEvent.click(
        await canvas.findByRole("checkbox", { name: `Select record ${rowNumber}` }),
      )
    }
    await userEvent.click(canvas.getByRole("button", { name: "Move to subset" }))
  },
}

/** The records of one status alone: the summary above them still counts them all. */
export const RecordsOfOneStatus: Story = {
  parameters: evaluation({
    url: (world) =>
      `${conversationDatasetUrlOf(world, "Pricing questions")}?recordStatus=validated`,
  }),
}

/** A status no record of the dataset has. */
export const NoRecordOfStatus: Story = {
  parameters: evaluation({
    world: () => {
      const world = buildEvalWorld()
      for (const { records } of world.conversationDatasets) {
        for (const record of records) record.status = "draft"
      }
      return world
    },
    url: (world) =>
      `${conversationDatasetUrlOf(world, "Pricing questions")}?recordStatus=validated`,
  }),
}

/** Records picked, and the statuses they can all get. */
export const SetRecordsStatus: Story = {
  parameters: Dataset.parameters,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    for (const rowNumber of [4, 5]) {
      await userEvent.click(
        await canvas.findByRole("checkbox", { name: `Select record ${rowNumber}` }),
      )
    }
    await userEvent.click(canvas.getByRole("button", { name: "Set status" }))
  },
}

/** A dataset for who may not change it: the statuses show, with nothing to change them. */
export const ReadOnlyDataset: Story = {
  parameters: evaluation({
    world: () => {
      const world = buildEvalWorld()
      for (const project of world.projects) {
        project.permissions = project.permissions.filter(
          (permission) => permission !== EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
        )
      }
      return world
    },
    url: (world) => conversationDatasetUrlOf(world, "Pricing questions"),
  }),
}

/** The side panel that starts an evaluation, on the subset that shows: it asks its records alone. */
export const RunEvaluationOnSubset: Story = {
  parameters: evaluation({
    world: buildDatasetSubsetsWorld,
    url: (world) => subsetUrlOf(world, "Plans", "&run=true"),
  }),
}

/** The side panel that starts an evaluation, on a subset with no record: nothing to run. */
export const RunEvaluationOnEmptySubset: Story = {
  parameters: evaluation({
    world: buildDatasetSubsetsWorld,
    url: (world) => subsetUrlOf(world, "Refunds", "&run=true"),
  }),
}

/** The runs of a dataset with subsets: each names the records it asked. */
export const DatasetRunsWithSubsets: Story = {
  parameters: evaluation({
    world: buildDatasetSubsetsWorld,
    url: (world) =>
      `${conversationDatasetUrlOf(world, "Pricing questions")}?tab=runs&status=completed`,
  }),
}

/** A run of one subset: its page names the subset next to the dataset. */
export const SubsetRun: Story = {
  parameters: evaluation({
    world: buildDatasetSubsetsWorld,
    url: (world) => conversationRunUrlOf(world, "completed"),
  }),
}

/** The runs of a dataset: one under way, two over and one that failed. */
export const DatasetRuns: Story = {
  parameters: evaluation({
    url: (world) => `${conversationDatasetUrlOf(world, "Pricing questions")}?tab=runs`,
  }),
}

/** The side panel of a dataset's page that starts an evaluation: the agent's version, the judge, its instructions and how many records. */
export const RunEvaluation: Story = {
  parameters: evaluation({
    url: (world) => `${conversationDatasetUrlOf(world, "Pricing questions")}?run=true`,
  }),
}

/** Opens the instructions the project's evaluators saved for the judge, newest first. */
async function openSavedInstructions(canvasElement: HTMLElement) {
  const body = within(canvasElement.ownerDocument.body)
  await userEvent.click(
    // The button reads its label, then the instructions it shows.
    await body.findByRole("button", { name: /^Instructions for the judge \(optional\)/ }),
  )
  return body
}

/** The saved instructions of the judge, to pick from, or new ones. */
export const PickJudgeInstructions: Story = {
  parameters: RunEvaluation.parameters,
  play: async ({ canvasElement }) => {
    await openSavedInstructions(canvasElement)
  },
}

/** A project whose evaluators saved no instructions yet: only new ones to write. */
export const NoSavedJudgeInstructions: Story = {
  parameters: evaluation({
    world: buildNoSavedJudgeInstructionWorld,
    url: (world) => `${conversationDatasetUrlOf(world, "Pricing questions")}?run=true`,
  }),
  play: async ({ canvasElement }) => {
    await openSavedInstructions(canvasElement)
  },
}

/** A search that no saved instructions hold. */
export const SearchJudgeInstructionsNoMatch: Story = {
  parameters: RunEvaluation.parameters,
  play: async ({ canvasElement }) => {
    const body = await openSavedInstructions(canvasElement)
    fireEvent.change(await body.findByPlaceholderText("Search the saved instructions"), {
      target: { value: "refund" },
    })
  },
}

/** Saved instructions picked: they fill the field, under who saved them and when. */
export const SavedJudgeInstructions: Story = {
  parameters: RunEvaluation.parameters,
  play: async ({ canvasElement }) => {
    const body = await openSavedInstructions(canvasElement)
    await userEvent.click(await body.findByRole("option", { name: /^Only grade the facts/ }))
  },
}

/** Saved instructions changed: the run saves them as new instructions, which can be undone. */
export const ChangedJudgeInstructions: Story = {
  parameters: RunEvaluation.parameters,
  play: async ({ canvasElement }) => {
    const body = await openSavedInstructions(canvasElement)
    await userEvent.click(await body.findByRole("option", { name: /^Only grade the facts/ }))
    // Written at once, as a paste: one change of the field.
    fireEvent.change(
      body.getByRole("textbox", { name: "Text of the instructions for the judge" }),
      {
        target: {
          value:
            "Only grade the facts: ignore the tone, the length and the formatting of the answer. Accept a rounded price.",
        },
      },
    )
  },
}

/** A run that is over: its figures, then each record with the agent's answer and its score. */
export const CompletedRun: Story = {
  parameters: evaluation({ url: (world) => conversationRunUrlOf(world, "completed") }),
}

/**
 * Opens the Judge tab of what a run used, « Agent and judge », the default tab of its page: the
 * bar's side panel button opens the panel on it, unless the window had room and it showed by
 * itself.
 */
async function openJudgeTab(canvasElement: HTMLElement) {
  const body = within(canvasElement.ownerDocument.body)
  await body.findByRole("heading", { name: /^Run of / })
  const button = body.queryByRole("button", { name: "Show the side panel" })
  if (button) await userEvent.click(button)
  const panel = await body.findByRole("complementary", { name: "Agent and judge" })
  await userEvent.click(within(panel).getByRole("tab", { name: "Judge" }))
}

/** The judge of a run that is over, whose instructions nobody saved yet: a button saves them. */
export const RunJudgeInstructionsToSave: Story = {
  parameters: CompletedRun.parameters,
  play: async ({ canvasElement }) => openJudgeTab(canvasElement),
}

/** The judge of a run whose instructions are saved: who saved them, and when. */
export const RunJudgeInstructionsSaved: Story = {
  parameters: evaluation({
    world: buildSavedJudgeInstructionWorld,
    url: (world) => conversationRunUrlOf(world, "completed"),
  }),
  play: async ({ canvasElement }) => openJudgeTab(canvasElement),
}

/** The judge of a run that got no instructions: nothing to save. */
export const RunJudgeNoInstructions: Story = {
  parameters: evaluation({ url: (world) => conversationRunUrlOf(world, "failed") }),
  play: async ({ canvasElement }) => openJudgeTab(canvasElement),
}

/** The instructions of a run that the API does not save: the person is asked to try again. */
export const RunJudgeInstructionsSaveFails: Story = {
  parameters: evaluation({
    handlers: () => [mockRoute(EvalJudgeInstructionsRoutes.createOne, () => apiError(500))],
    url: (world) => conversationRunUrlOf(world, "completed"),
  }),
  play: async ({ canvasElement }) => {
    await openJudgeTab(canvasElement)
    const body = within(canvasElement.ownerDocument.body)
    await userEvent.click(await body.findByRole("button", { name: "Save these instructions" }))
  },
}

/** The description of a run that is over, in its field, which the person changes or clears. */
export const EditRunDescription: Story = {
  parameters: CompletedRun.parameters,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)
    await userEvent.click(await body.findByRole("button", { name: "Edit the description" }))
  },
}

/** A description the API does not save: the person is asked to try again, and keeps the text. */
export const RunDescriptionSaveFails: Story = {
  parameters: evaluation({
    handlers: () => [mockRoute(EvalConversationRunsRoutes.updateOne, () => apiError(500))],
    url: (world) => conversationRunUrlOf(world, "completed"),
  }),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)
    await userEvent.click(await body.findByRole("button", { name: "Edit the description" }))
    await userEvent.click(await body.findByRole("button", { name: "Save" }))
  },
}

/** The description of a run, for who may not change the run: it shows, with nothing to edit it. */
export const RunDescriptionReadOnly: Story = {
  parameters: evaluation({
    world: buildRunReaderWorld,
    url: (world) => conversationRunUrlOf(world, "completed"),
  }),
}

/** A run under way, which a person can cancel: some records wait for their answer. */
export const RunUnderWay: Story = {
  parameters: evaluation({ url: (world) => conversationRunUrlOf(world, "running") }),
}

/** A run that failed before it asked a record, which a person can retry. */
export const FailedRun: Story = {
  parameters: evaluation({ url: (world) => conversationRunUrlOf(world, "failed") }),
}

/** A run a person stopped: the records it had not asked yet stand as not asked. */
export const CancelledRun: Story = {
  parameters: evaluation({
    world: buildCancelledRunWorld,
    url: (world) => conversationRunUrlOf(world, "cancelled"),
  }),
}

/** The form that starts an evaluation, in a project where no model can judge it. */
export const RunEvaluationWithNoJudge: Story = {
  parameters: evaluation({
    handlers: () => [
      mockRoute(EvalAgentsRoutes.getModels, () => ({ models: [], defaults: { judge: "" } })),
    ],
    url: (world) => `${conversationDatasetUrlOf(world, "Pricing questions")}?run=true`,
  }),
}

/** The two runs that are over, side by side: their figures, then the score of each record. */
export const CompareRuns: Story = {
  parameters: evaluation({ url: conversationCompareUrlOf }),
}

/**
 * A series of three runs, over, with what a person said about it: its figures, its runs, then its
 * records, the unstable one first.
 */
export const RunSeries: Story = {
  parameters: evaluation({
    world: () => {
      const world = buildConversationRunSeriesWorld()
      required(world.conversationRunSeries[0], "a series").series.description =
        "Checks the answers after the pricing change"
      return world
    },
    url: conversationRunSeriesUrlOf,
  }),
}

/** The page of a run of a series: no Delete of its own, but the way to its series. */
export const RunOfSeries: Story = {
  parameters: evaluation({
    world: buildConversationRunSeriesWorld,
    url: (world) => conversationSeriesRunUrlOf(world, 1),
  }),
}

/** The sheet of a record of a series: what each run answered, in the order of the runs. */
export const RunSeriesRecord: Story = {
  parameters: evaluation({ world: buildConversationRunSeriesWorld, url: seriesRecordUrlOf }),
}

/** A series under way with one run over: too few to measure its stability, and the way to stop it. */
export const RunSeriesUnderWay: Story = {
  parameters: evaluation({
    world: () => buildConversationRunSeriesWorld({ completedRuns: 1 }),
    url: conversationRunSeriesUrlOf,
  }),
}

/** The URL of the first record of the first series of the world, its sheet open. */
function seriesRecordUrlOf(world: EvalWorld) {
  const [row] = required(world.conversationRunSeries[0], "a series").rows ?? []
  return `${conversationRunSeriesUrlOf(world)}?record=${required(row, "a row").key}`
}

/**
 * A series of three runs whose last one ended as `status` after the first two completed: the
 * series ends with it.
 */
function buildEndedSeriesWorld(status: "failed" | "cancelled") {
  const world = buildConversationRunSeriesWorld({ completedRuns: 2 })
  const { series } = required(world.conversationRunSeries[0], "a series")
  series.status = status
  series.runs = series.runs.map((run) => (run.status === "completed" ? run : { ...run, status }))
  for (const entry of world.conversationRuns) {
    if (entry.run.seriesId === series.id && entry.run.status !== "completed") {
      entry.run.status = status
    }
  }
  return world
}

/**
 * The side panel that starts an evaluation, in a project that may repeat one: how many times it
 * runs, once by default.
 */
export const RunEvaluationWithRepetitions: Story = {
  parameters: evaluation({
    world: buildConversationRunSeriesWorld,
    url: (world) => `${conversationDatasetUrlOf(world, "Pricing questions")}?run=true`,
  }),
}

export const WeeklySchedules: Story = {
  parameters: evaluation({
    world: buildScheduledConversationWorld,
    url: (world) => conversationDatasetUrlOf(world, "Pricing questions"),
  }),
}

export const ScheduleListError: Story = {
  parameters: evaluation({
    world: () => withSchedules(buildConversationRunSeriesWorld()),
    handlers: () => [mockRoute(EvalConversationSchedulesRoutes.getAll, () => apiError(500))],
    url: (world) => conversationDatasetUrlOf(world, "Pricing questions"),
  }),
}

export const ScheduleEvaluation: Story = {
  parameters: evaluation({
    world: () => withSchedules(buildConversationRunSeriesWorld()),
    url: (world) => `${conversationDatasetUrlOf(world, "Pricing questions")}?run=true`,
  }),
}

/** The runs of a dataset with a series: each run of the series has its place, which opens it. */
export const DatasetRunsWithSeries: Story = {
  parameters: evaluation({
    world: buildConversationRunSeriesWorld,
    url: (world) =>
      `${conversationDatasetUrlOf(world, "Pricing questions")}?tab=runs&status=completed`,
  }),
}

/** A page of the records of a series that could not load: the table says so, with a retry. */
export const RunSeriesRecordsFailToLoad: Story = {
  parameters: evaluation({
    world: buildConversationRunSeriesWorld,
    // The first page, which every page reads for its figures, loads; the second one fails.
    handlers: (world) => [
      mockRoute(EvalConversationRunSeriesRoutes.getStability, ({ query }) =>
        query.page > 0
          ? apiError(500)
          : buildConversationRunSeriesStability(
              stabilityOf(required(world.conversationRunSeries[0], "a series"), query),
            ),
      ),
    ],
    url: (world) => `${conversationRunSeriesUrlOf(world)}?page=1`,
  }),
}

/** The sheet of a record of a series that could not load: it says so, with a retry. */
export const RunSeriesRecordFailsToLoad: Story = {
  parameters: evaluation({
    world: buildConversationRunSeriesWorld,
    handlers: () => [mockRoute(EvalConversationRunSeriesRoutes.getRecord, () => apiError(500))],
    url: seriesRecordUrlOf,
  }),
}

/** A series whose last run failed: the series failed, and its figures count the two others. */
export const FailedRunSeries: Story = {
  parameters: evaluation({
    world: () => buildEndedSeriesWorld("failed"),
    url: conversationRunSeriesUrlOf,
  }),
}

/** A series a person cancelled before its last run ended. */
export const CancelledRunSeries: Story = {
  parameters: evaluation({
    world: () => buildEndedSeriesWorld("cancelled"),
    url: conversationRunSeriesUrlOf,
  }),
}
