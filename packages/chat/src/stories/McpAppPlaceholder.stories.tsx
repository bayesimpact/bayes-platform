import type { Meta, StoryObj } from "@storybook/react-vite"
import { McpAppPlaceholder } from "../components/McpAppPlaceholder"

/** What the card of an MCP App shows while its HTML or the app itself loads. */
const meta = {
  title: "Chat/Reply/McpAppPlaceholder",
  component: McpAppPlaceholder,
  // It covers the card it stands in, as the list and the card place it.
  decorators: [
    (Story) => (
      <div className="relative min-h-18 w-xl max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof McpAppPlaceholder>

export default meta
type Story = StoryObj<typeof meta>

/** The Bayes Impact loader and its shimmering text, over the card's place. */
export const Default: Story = {}
