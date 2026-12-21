import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { fn } from "storybook/test"
import { DocumentTagFilterPicker } from "../components/DocumentTagFilterPicker"

/**
 * The documents a new conversation searches, for an agent whose settings let each conversation
 * narrow its search to one tag: the playground, the Desk and Evaluation show it before the first
 * message.
 */
const PRODUCT = { id: "1d3c1f0a-6f0e-4a5b-8c2d-0a1b2c3d4e01", name: "Product" }
const PRICING = { id: "1d3c1f0a-6f0e-4a5b-8c2d-0a1b2c3d4e02", name: "Pricing" }
const SUPPORT = { id: "1d3c1f0a-6f0e-4a5b-8c2d-0a1b2c3d4e03", name: "Support" }

const meta = {
  title: "Chat/Message box/DocumentTagFilterPicker",
  component: DocumentTagFilterPicker,
  args: {
    options: [PRODUCT, PRICING, SUPPORT],
    value: "",
    defaultTagId: null,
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

/** The agent's default comes first, taken while the person picks nothing (`defaultTagId`). */
export const WithDefault: Story = {
  args: { defaultTagId: PRICING.id },
}

/** The person tried to send without a pick, and the agent has no default (`isMissing`). */
export const Missing: Story = {
  args: { isMissing: true },
}

/** Two tags share a name, as two tags under different parents may: each is its own choice. */
export const SameName: Story = {
  args: { options: [PRODUCT, PRICING, { ...PRICING, id: SUPPORT.id }] },
}

/** No tag left to pick: the agent no longer searches the tags of its filter. */
export const NoTag: Story = {
  args: { options: [] },
}

/** While the conversation starts (`isDisabled`). */
export const Disabled: Story = {
  args: { value: SUPPORT.id, isDisabled: true },
}
