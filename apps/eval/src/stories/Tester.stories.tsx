import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"
import { campaignOf, campaignUrlOf, testerSessionUrlOf } from "@/test/eval-urls"
import {
  buildClosedTesterCampaignWorld,
  buildParticipantWorld,
  buildSeveralCampaignAgentsWorld,
  type EvalWorld,
} from "@/test/factories/eval-world.factory"
import { evaluation } from "@/test/msw/story-api"
import { evalMeta } from "./eval-meta"

const testUrlOf = (world: EvalWorld) => `${campaignUrlOf(world, "Support assistant pilot")}/test`

/** A participant who started no session yet. */
function buildNoSessionWorld(): EvalWorld {
  return { ...buildParticipantWorld(), testerSessions: {} }
}

/** A review campaign for one of its testers, who holds no role on the project. */
const meta = {
  title: "Evaluation/Tester",
  ...evalMeta,
  parameters: evaluation({ world: buildParticipantWorld, url: testUrlOf }),
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** The campaign: the agent to test, the tester's sessions and the final survey. */
export const Campaign: Story = {}

/**
 * A tester on campaigns of two agents: the top of the sidebar switches agent, and the command
 * center lists the agents of their campaigns under Your campaigns.
 */
export const SeveralAgents: Story = {
  parameters: evaluation({ world: buildSeveralCampaignAgentsWorld, url: testUrlOf }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: /^Switch agent/ }))
  },
}

/** A closed campaign: it says so, and lists the tester's sessions with nothing left to do. */
export const ClosedTesterCampaign: Story = {
  parameters: evaluation({ world: buildClosedTesterCampaignWorld, url: testUrlOf }),
}

/** A closed campaign where the tester started no session. */
export const ClosedTesterCampaignNoSession: Story = {
  parameters: evaluation({
    world: () => ({ ...buildClosedTesterCampaignWorld(), testerSessions: {} }),
    url: testUrlOf,
  }),
}

export const NoSession: Story = {
  parameters: evaluation({ world: buildNoSessionWorld, url: testUrlOf }),
}

/** A world whose agent lets each session pick the part of its knowledge base it searches. */
function buildDocumentTagFilterWorld(): EvalWorld {
  const world = buildParticipantWorld()
  const campaign = campaignOf(world, "Support assistant pilot")
  world.documentTagFilters[campaign.agentId] = {
    options: [
      { id: crypto.randomUUID(), name: "Pricing" },
      { id: crypto.randomUUID(), name: "Support" },
    ],
    defaultTagId: null,
  }
  return world
}

/** A new session asks which part of the agent's knowledge base it searches. */
export const StartSessionWithDocumentTagFilter: Story = {
  parameters: evaluation({ world: buildDocumentTagFilterWorld, url: testUrlOf }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Start a session" }))
  },
}

/** A session with the agent: the conversation, and the way to end it with feedback. */
export const Session: Story = {
  parameters: evaluation({
    world: buildParticipantWorld,
    url: (world) => testerSessionUrlOf(world, "Support assistant pilot", 0),
  }),
}

/**
 * A session the tester ends: their feedback in a tab of the side panel, beside the conversation,
 * which stays in view. The chat's forms and resources open beside it, as tabs.
 */
export const GiveFeedback: Story = {
  parameters: Session.parameters,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)
    await userEvent.click(
      await body.findByRole("button", { name: "End the session and give feedback" }),
    )
  },
}

/** A participant whose open session has a form the agent is filling. */
function buildFormInProgressWorld(): EvalWorld {
  const world = buildParticipantWorld()
  const campaignId = campaignOf(world, "Support assistant pilot").id
  world.testerSessions[campaignId] = (world.testerSessions[campaignId] ?? []).map(
    (session, index) =>
      index === 0
        ? {
            ...session,
            forms: [
              {
                agentId: session.agentId,
                status: "in_progress",
                state: { plan: "Pro" },
                updatedAt: Date.now(),
              },
            ],
          }
        : session,
  )
  return world
}

/**
 * A session the tester ends while the agent fills a form: their feedback, written in part, and
 * the form, both tabs of the side panel. The form is in front; the feedback waits behind it, as
 * the tester left it.
 */
export const FeedbackBesideForm: Story = {
  parameters: evaluation({
    world: buildFormInProgressWorld,
    url: (world) => testerSessionUrlOf(world, "Support assistant pilot", 0),
  }),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)
    await userEvent.click(
      await body.findByRole("button", { name: "End the session and give feedback" }),
    )
    const feedback = await body.findByRole("complementary", { name: "How was this session?" })
    await userEvent.type(
      within(feedback).getByRole("textbox", { name: "Comment" }),
      "Clear answers, a bit long.",
    )
    await userEvent.click(await body.findByRole("button", { name: "Open in the panel" }))
    await userEvent.click(await body.findByRole("menuitem", { name: "Form in progress" }))
  },
}

/** A session whose feedback is given: it stays readable. */
export const RatedSession: Story = {
  parameters: evaluation({
    world: buildParticipantWorld,
    url: (world) => testerSessionUrlOf(world, "Support assistant pilot", 1),
  }),
}

/** The survey a tester fills when they finish taking part. */
export const FinalSurvey: Story = {
  parameters: evaluation({
    world: buildParticipantWorld,
    url: (world) => `${testUrlOf(world)}/survey`,
  }),
}
