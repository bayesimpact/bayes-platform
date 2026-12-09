import type { Meta, StoryObj } from "@storybook/react-vite"
import { conversationRunSeriesUrlOf, extractionRunSeriesUrlOf } from "@/test/eval-urls"
import {
  buildConversationRunSeriesWorld,
  buildExtractionRunSeriesWorld,
  type EvalWorld,
} from "@/test/factories/eval-world.factory"
import { evaluation } from "@/test/msw/story-api"
import { required } from "@/test/required"
import { evalMeta } from "./eval-meta"

/** The series of runs of an agent: the same run started several times, to measure how stable it is. */
const meta = {
  title: "Evaluation/Run series",
  ...evalMeta,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** The key of the first row of a series of the world: the least stable record. */
const firstRowKeyOf = (rows: { key: string }[] | undefined) =>
  required(rows?.[0], "a row of the series").key

/** A conversation series of three runs, over: its figures, then its records, the unstable one first. */
export const ConversationSeries: Story = {
  parameters: evaluation({
    world: buildConversationRunSeriesWorld,
    url: conversationRunSeriesUrlOf,
  }),
}

/** The sheet of a record of a conversation series: what each run answered, in the order of the runs. */
export const ConversationSeriesRecord: Story = {
  parameters: evaluation({
    world: buildConversationRunSeriesWorld,
    url: (world: EvalWorld) =>
      `${conversationRunSeriesUrlOf(world)}?record=${firstRowKeyOf(world.conversationRunSeries[0]?.rows)}`,
  }),
}

/** A series under way with one run over: too few to measure its stability, and the way to stop it. */
export const ConversationSeriesUnderWay: Story = {
  parameters: evaluation({
    world: () => buildConversationRunSeriesWorld({ completedRuns: 1 }),
    url: conversationRunSeriesUrlOf,
  }),
}

/** An extraction series of three runs: where each record stands in each run, and the fields that vary. */
export const ExtractionSeries: Story = {
  parameters: evaluation({
    world: buildExtractionRunSeriesWorld,
    url: extractionRunSeriesUrlOf,
  }),
}

/** The sheet of a record of an extraction series: each field each run returned, the mismatches marked. */
export const ExtractionSeriesRecord: Story = {
  parameters: evaluation({
    world: buildExtractionRunSeriesWorld,
    url: (world: EvalWorld) =>
      `${extractionRunSeriesUrlOf(world)}?record=${firstRowKeyOf(world.extractionRunSeries[0]?.rows)}`,
  }),
}
