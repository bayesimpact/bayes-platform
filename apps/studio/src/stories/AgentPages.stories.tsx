import type { Meta, StoryObj } from "@storybook/react-vite"
import { buildAgentPagesWorld } from "@/test/factories/studio-world.factory"
import { studio } from "@/test/msw/story-api"
import { agentUrlOf } from "@/test/studio-urls"
import { studioMeta } from "./studio-meta"

/** A story that opens one page of the world's first agent. */
const page = (path: string) =>
  studio({
    world: buildAgentPagesWorld,
    url: (world) => `${agentUrlOf(world, "Helpful Assistant")}/${path}`,
  })

/**
 * The pages about an agent, beside its playground, which its sidebar links to: its analytics,
 * the feedback on its replies, its members and the safety review of its sessions.
 */
const meta = {
  title: "Studio/Agent pages",
  ...studioMeta,
  parameters: page("analytics"),
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** The conversations of the last 7 days, with a note on the sessions left out and the categories. */
export const Analytics: Story = {}

/** The same metrics over a month: the days share the width, and fewer of them get a label. */
export const AnalyticsOverAMonth: Story = { parameters: page("analytics?range=%22last-30-days%22") }

/** The feedback people left on the agent's replies, each with the reply it is about. */
export const Feedback: Story = { parameters: page("f") }

/** The members of the agent with their roles, and the invitations nobody answered yet. */
export const Members: Story = { parameters: page("members") }

/** The safety review, for a person granted it: a session opened by its id or by its category. */
export const SafetyReview: Story = { parameters: page("safety") }
