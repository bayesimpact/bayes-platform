import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { DictationButton } from "../components/DictationButton"

/**
 * The microphone of the message box: it starts recording, then stops, and waits while the
 * platform turns the recording into text. A recording shows its time.
 */
const meta = {
  title: "Chat/Message box/DictationButton",
  component: DictationButton,
  args: { status: "idle", onToggle: fn() },
} satisfies Meta<typeof DictationButton>

export default meta
type Story = StoryObj<typeof meta>

/** Off: a muted microphone, "Dictate your message". */
export const Idle: Story = {}

/** Recording: a filled stop button that pulses, after the time of the recording. */
export const Recording: Story = {
  args: { status: "recording" },
}

/** Reading the recording: a spinner, and the button waits. */
export const Transcribing: Story = {
  args: { status: "transcribing" },
}
