import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { campaignUrlOf, reviewSessionUrlOf } from "@/test/eval-urls"
import {
  buildParticipantWorld,
  buildReviewerEvaluatorWorld,
} from "@/test/factories/eval-world.factory"
import { evaluation } from "@/test/msw/story-api"
import { evalMeta } from "./eval-meta"

/** A review campaign for one of its reviewers, who holds no role on the project. */
const meta = {
  title: "Evaluation/Reviewer",
  ...evalMeta,
  parameters: evaluation({
    world: buildParticipantWorld,
    url: (world) => `${campaignUrlOf(world, "Pricing questions")}/review`,
  }),
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** The sessions to review: one to do, one reviewed, one with no message. */
export const Sessions: Story = {}

/** A session before the reviewer's own review: the tester's opinion stays hidden. */
export const BlindSession: Story = {
  parameters: evaluation({
    world: buildParticipantWorld,
    url: (world) => reviewSessionUrlOf(world, "Pricing questions", 0),
  }),
}

/** A session the reviewer reviewed: the tester's feedback, the form and the other reviews. */
export const ReviewedSession: Story = {
  parameters: evaluation({
    world: buildParticipantWorld,
    url: (world) => reviewSessionUrlOf(world, "Pricing questions", 1),
  }),
}

/**
 * A reviewer who also evaluates the project: they save a reply of the session as a test case, in
 * a dialog over the transcript.
 */
export const SaveAsTestCase: Story = {
  parameters: evaluation({
    world: () => buildReviewerEvaluatorWorld(),
    url: (world) => reviewSessionUrlOf(world, "Pricing questions", 0),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const [save] = await canvas.findAllByRole("button", { name: "Save as test case" })
    // The button waits for the datasets of the project.
    await waitFor(() => expect(save).toBeEnabled())
    if (save) await userEvent.click(save)
  },
}

/** A closed campaign: the sessions and the reviews show, and take no change. */
export const ClosedCampaign: Story = {
  parameters: evaluation({
    world: buildParticipantWorld,
    url: (world) => reviewSessionUrlOf(world, "Spring review", 0),
  }),
}

export const Report: Story = {
  parameters: evaluation({
    world: buildParticipantWorld,
    url: (world) => `${campaignUrlOf(world, "Pricing questions")}/review/report`,
  }),
}
