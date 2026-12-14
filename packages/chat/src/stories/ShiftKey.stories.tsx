import { KbdGroup } from "@bayes-platform/app-ui/components/kbd"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { EnterKey } from "../components/EnterKey"
import { ShiftKey } from "../components/ShiftKey"

/** The Shift key, drawn as ⇧, and named "Shift" for screen readers. */
const meta = {
  title: "Chat/Message box/ShiftKey",
  component: ShiftKey,
} satisfies Meta<typeof ShiftKey>

export default meta
type Story = StoryObj<typeof meta>

/** The key alone. */
export const Default: Story = {}

/** Shift+Enter, as the hint of the message box shows it to start a new line. */
export const WithEnter: Story = {
  render: () => (
    <p className="flex items-center gap-1 text-muted-foreground">
      <KbdGroup>
        <ShiftKey />
        <EnterKey />
      </KbdGroup>{" "}
      for a new line
    </p>
  ),
}
