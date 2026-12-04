import type { Meta, StoryObj } from "@storybook/react-vite"
import { useId, useState } from "react"
import { expect, fn, userEvent, waitFor, within } from "storybook/test"
import { MessageEditor, type MessageEditorProps } from "../components/MessageEditor"

/**
 * The editor keeps its text in the page: this wrapper holds it, shows the string the app reads
 * under the field, and reports each change to `onContentChange`.
 */
function ControlledEditor(props: MessageEditorProps) {
  const [content, setContent] = useState(props.content)
  const hintId = useId()
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
      <div className="rounded-3xl border bg-background shadow-sm">
        <MessageEditor
          {...props}
          describedBy={hintId}
          content={content}
          onContentChange={(next) => {
            setContent(next)
            props.onContentChange(next)
          }}
        />
      </div>
      <p id={hintId} className="text-xs text-muted-foreground">
        Enter sends, Shift+Enter starts a new line. A passage between backticks becomes a chip.
      </p>
      <pre className="rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap">
        {content === "" ? "(empty)" : content}
      </pre>
    </div>
  )
}

/**
 * The text field of the message box, on Tiptap: a passage between backticks becomes a chip as
 * soon as its second backtick is typed or pasted, and leaves as that same text. Under the field,
 * the string the rest of the app reads.
 */
const meta = {
  title: "Chat/Message box/MessageEditor",
  component: MessageEditor,
  args: {
    label: "Message to Helpful Assistant",
    describedBy: "",
    content: "",
    onContentChange: fn(),
    onSubmit: fn(),
  },
  render: (args) => <ControlledEditor key={args.content} {...args} />,
} satisfies Meta<typeof MessageEditor>

export default meta
type Story = StoryObj<typeof meta>

/** An empty field, which takes the focus. */
export const Empty: Story = {}

/** Plain text. */
export const WithText: Story = {
  args: { content: "Which plan should I pick for a team of five?" },
}

/** Passages between backticks show as chips. */
export const WithInlineCode: Story = {
  args: { content: "Set `seats` to `5` in the `Billing` tab." },
}

/** One line per paragraph. */
export const Multiline: Story = {
  args: { content: "First question: the price.\nSecond question: the seats.\n\nThanks!" },
}

/** A backtick left open stays plain text. */
export const UnclosedBacktick: Story = {
  args: { content: "The field `plan_id is missing" },
}

/** The person types a passage between backticks: it turns into a chip at the second one. */
export const TypeInlineCode: Story = {
  play: async ({ canvasElement }) => {
    const box = await within(canvasElement).findByRole("textbox")
    await userEvent.click(box)
    await userEvent.type(box, "Open the `Billing` tab")
    await waitFor(() => expect(box.querySelector("code")).not.toBeNull())
  },
}

/** Enter calls `onSubmit`; Shift+Enter starts a new line. */
export const EnterSubmits: Story = {
  args: { content: "Which plan should I pick?" },
  play: async ({ args, canvasElement }) => {
    const box = await within(canvasElement).findByRole("textbox")
    await userEvent.click(box)
    await userEvent.keyboard("{Shift>}{Enter}{/Shift}And the price?")
    await userEvent.keyboard("{Enter}")
    await waitFor(() => expect(args.onSubmit).toHaveBeenCalled())
  },
}
