import type { Meta, StoryObj } from "@storybook/react-vite"
import { DotGridLoader } from "../components/DotGridLoader"

/**
 * The Bayes Impact loader, the one of the chat widget partners embed: the star of the logo draws
 * itself in a random order, a sheen crosses it, and its dots swap places before the next draw. It
 * shows while the agent thinks or calls a tool, and while an MCP App card loads.
 */
const meta = {
  title: "Chat/Reply/DotGridLoader",
  component: DotGridLoader,
} satisfies Meta<typeof DotGridLoader>

export default meta
type Story = StoryObj<typeof meta>

/** At the size of an icon, in the primary colour, as the steps of a reply show it. */
export const Default: Story = {}

/** Larger, to see the draw, the sheen and the dots that swap places. */
export const Large: Story = {
  args: { className: "size-16" },
}
