import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, within } from "storybook/test"
import { McpAppNotice } from "../components/McpAppNotice"

/**
 * What a reply shows in place of an MCP App card that could not render, under the tool's text:
 * one neutral line, which guesses no cause. When the sandbox page is what did not load, the line
 * opens on the address the card loads from.
 */
const meta = {
  title: "Chat/Reply/McpAppNotice",
  component: McpAppNotice,
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof McpAppNotice>

export default meta
type Story = StoryObj<typeof meta>

/** The app itself failed: the line alone, with nothing to open. */
export const Default: Story = {}

/** The sandbox page did not load: the line can be opened. */
export const WithSandboxOrigin: Story = {
  args: { sandboxOrigin: "https://3f2a9c.usercontent.example" },
}

/** The same notice, opened: the address to pass on to an IT team or to the support. */
export const Opened: Story = {
  args: { sandboxOrigin: "https://3f2a9c.usercontent.example" },
  // The line is found by its role, not its text: Storybook may run in another language.
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button"))
    await expect(await canvas.findByText("3f2a9c.usercontent.example")).toBeVisible()
  },
}
