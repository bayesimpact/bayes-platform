import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { fn } from "storybook/test"
import { FormsButton, type FormsButtonProps } from "../components/FormsButton"
import { buildForm } from "./story-data"

/**
 * The button in the bar above a conversation that opens the forms the agents fill in. It says
 * whether one is still in progress, and shows pressed while the panel is open.
 */
const meta = {
  title: "Chat/Panels/FormsButton",
  component: FormsButton,
  args: { forms: [buildForm()], isOpen: false, onToggle: fn() },
} satisfies Meta<typeof FormsButton>

export default meta
type Story = StoryObj<typeof meta>

/** A form in progress: the agent still fills it in. */
export const InProgress: Story = {}

/** Every form is concluded. */
export const Completed: Story = {
  args: { forms: [buildForm({ status: "concluded" })] },
}

/** One form concluded, another in progress: it reads as in progress. */
export const OneOfTwoInProgress: Story = {
  args: {
    forms: [
      buildForm({ status: "concluded" }),
      buildForm({
        agentId: "4fc27a8e-5b6d-4c9e-8f0a-1b2c3d4e5f60",
        agentName: "Billing Specialist",
      }),
    ],
  },
}

/** The panel is open: the button shows pressed. */
export const Open: Story = {
  args: { isOpen: true },
}

/** A click opens the panel, and the next one closes it. */
export const Toggle: Story = {
  render: (args) => <ToggledFormsButton {...args} />,
}

function ToggledFormsButton(args: FormsButtonProps) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <FormsButton
      {...args}
      isOpen={isOpen}
      onToggle={() => {
        args.onToggle()
        setIsOpen((current) => !current)
      }}
    />
  )
}
