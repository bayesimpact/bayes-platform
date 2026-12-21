import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { fn } from "storybook/test"
import { DocumentTagFilterPicker } from "../components/DocumentTagFilterPicker"

/**
 * The documents a new conversation searches, for an agent whose settings let each conversation
 * narrow its search to one tag: the playground, the Desk and Evaluation show it before the first
 * message.
 */
const meta = {
  title: "Chat/Message box/DocumentTagFilterPicker",
  component: DocumentTagFilterPicker,
  args: {
    options: ["Product", "Pricing", "Support"],
    value: "",
    defaultValue: null,
    isMissing: false,
    onChange: fn(),
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value)
    return (
      <div className="max-w-md">
        <DocumentTagFilterPicker
          {...args}
          value={value}
          onChange={(next) => {
            setValue(next)
            args.onChange(next)
          }}
        />
      </div>
    )
  },
} satisfies Meta<typeof DocumentTagFilterPicker>

export default meta
type Story = StoryObj<typeof meta>

/** No default: the person picks one of the tags. */
export const Default: Story = {}

/** The agent's default comes first, taken while the person picks nothing (`defaultValue`). */
export const WithDefault: Story = {
  args: { defaultValue: "Pricing" },
}

/** The person tried to send without a pick, and the agent has no default (`isMissing`). */
export const Missing: Story = {
  args: { isMissing: true },
}

/** No tag listed, as for a router that passes the pick to its sub-agents: the person types it. */
export const FreeText: Story = {
  args: { options: [], defaultValue: "Product" },
}

/** While the conversation starts (`isDisabled`). */
export const Disabled: Story = {
  args: { value: "Support", isDisabled: true },
}
