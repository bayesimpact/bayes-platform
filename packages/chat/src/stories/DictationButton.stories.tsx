import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { fn } from "storybook/test"
import { DictationButton, type DictationButtonProps } from "../components/DictationButton"

/** The button with its own state, which a click toggles, as the message box does. */
function ToggledDictationButton(props: DictationButtonProps) {
  const [isListening, setIsListening] = useState(props.isListening)
  return (
    <DictationButton
      isListening={isListening}
      onToggle={() => {
        setIsListening(!isListening)
        props.onToggle()
      }}
    />
  )
}

/** The microphone of the message box: it starts the dictation, and stops it. */
const meta = {
  title: "Chat/Message box/DictationButton",
  component: DictationButton,
  args: { isListening: false, onToggle: fn() },
} satisfies Meta<typeof DictationButton>

export default meta
type Story = StoryObj<typeof meta>

/** Off: a muted microphone, "Dictate your message". */
export const NotListening: Story = {}

/** On: a filled button whose microphone pulses, "Stop the dictation". */
export const Listening: Story = {
  args: { isListening: true },
}

/** A click toggles it, as in the message box. */
export const Toggle: Story = {
  render: (args) => <ToggledDictationButton key={String(args.isListening)} {...args} />,
}
