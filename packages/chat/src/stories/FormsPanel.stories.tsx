import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { FormsPanel } from "../components/FormsPanel"
import { emptyForm, formOfEveryValue, secondAgentForm } from "./form-samples"
import { buildForm } from "./story-data"

/**
 * The forms the agents fill in from what the person tells them, in the side panel beside the
 * conversation. With several agents, each form is named by its agent.
 */
const meta = {
  title: "Chat/Panels/FormsPanel",
  component: FormsPanel,
  parameters: { layout: "fullscreen" },
  args: { forms: [buildForm()], onClose: fn() },
  decorators: [
    (Story) => (
      <div className="flex h-svh w-full">
        <div className="flex-1 p-6 text-sm text-muted-foreground">The conversation</div>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FormsPanel>

export default meta
type Story = StoryObj<typeof meta>

/** One form, of the conversation's agent: no heading. */
export const Default: Story = {}

/** A form with every kind of value, long enough to scroll. */
export const EveryKindOfValue: Story = {
  args: { forms: [formOfEveryValue] },
}

/** The conversation was handed to a second agent: each form under its agent's name. */
export const TwoAgents: Story = {
  args: { forms: [buildForm(), secondAgentForm] },
}

/** An agent with no name reads "Agent". */
export const AgentWithoutName: Story = {
  args: {
    forms: [buildForm(), { ...secondAgentForm, agentName: undefined }],
  },
}

/** A form the agent noted nothing in yet. */
export const NothingNoted: Story = {
  args: { forms: [emptyForm] },
}

/** On a phone, the panel covers the conversation. */
export const OnAPhone: Story = {
  globals: { viewport: { value: "iphone14", isRotated: false } },
}
