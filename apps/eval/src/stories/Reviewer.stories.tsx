import { EvalReviewerTestCasesRoutes } from "@bayes-platform/eval-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import type { RequestHandler } from "msw"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { campaignUrlOf, reviewSessionUrlOf } from "@/test/eval-urls"
import {
  buildParticipantWorld,
  buildReviewerEvaluatorWorld,
} from "@/test/factories/eval-world.factory"
import { apiError, mockRoute } from "@/test/msw/mock-route"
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

const buildReviewerEvaluatorSession = (handlers?: () => RequestHandler[]) =>
  evaluation({
    world: () => buildReviewerEvaluatorWorld(),
    handlers,
    url: (world) => reviewSessionUrlOf(world, "Pricing questions", 0),
  })

/** Opens the dialog that saves the first reply of the session as a test case. */
async function openTestCaseDialog(canvasElement: HTMLElement) {
  const body = within(canvasElement.ownerDocument.body)
  const [save] = await body.findAllByRole("button", { name: "Save as test case" })
  // The button waits for the datasets of the project.
  await waitFor(() => expect(save).toBeEnabled())
  if (save) await userEvent.click(save)
  return within(await body.findByRole("dialog", { name: "Save as test case" }))
}

/**
 * A reviewer who also evaluates the project: they save a reply of the session as a test case, in
 * a dialog over the transcript.
 */
export const SaveAsTestCase: Story = {
  parameters: buildReviewerEvaluatorSession(),
  play: async ({ canvasElement }) => {
    await openTestCaseDialog(canvasElement)
  },
}

/** The second step: the input and the expected answer drafted for the test case, to review. */
export const ReviewTestCase: Story = {
  parameters: SaveAsTestCase.parameters,
  play: async ({ canvasElement }) => {
    const dialog = await openTestCaseDialog(canvasElement)
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))
  },
}

/** A draft the LLM does not give: the person tries again, or changes their choices. */
export const TestCaseDraftFails: Story = {
  parameters: buildReviewerEvaluatorSession(() => [
    mockRoute(EvalReviewerTestCasesRoutes.draftInput, () => apiError(502)),
  ]),
  play: ReviewTestCase.play,
}

/** A test case the API does not save: the person keeps the texts and tries again. */
export const TestCaseSaveFails: Story = {
  parameters: buildReviewerEvaluatorSession(() => [
    mockRoute(EvalReviewerTestCasesRoutes.createOne, () => apiError(500)),
  ]),
  play: async ({ canvasElement }) => {
    const dialog = await openTestCaseDialog(canvasElement)
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))
    await userEvent.click(await dialog.findByRole("button", { name: "Save test case" }))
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
