import { Button } from "@bayes-platform/app-ui/components/button"
import { InputGroupButton } from "@bayes-platform/app-ui/components/input-group"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { ChevronDownIcon, ListIcon } from "lucide-react"
import { useState } from "react"
import { expect, fn, userEvent, waitFor, within } from "storybook/test"
import { Composer, type ComposerProps } from "../components/Composer"
import { installFakeMicrophone, removeMicrophone } from "./fake-microphone"
import { DICTATED_TEXT } from "./story-api"
import { AGENT_NAME, storyConversation } from "./story-data"

/**
 * The message box keeps its text in the page: this wrapper holds it, from the `content` of the
 * Controls, and reports each change to `onContentChange`.
 */
function ControlledComposer(props: ComposerProps) {
  const [content, setContent] = useState(props.content)
  return (
    <div className="mx-auto w-full max-w-3xl">
      <Composer
        {...props}
        content={content}
        onContentChange={(next) => {
          setContent(next)
          props.onContentChange(next)
        }}
      />
    </div>
  )
}

/**
 * The message box, as the shadcn Prompt Input: Enter sends, Shift+Enter starts a new line, the
 * paperclip attaches a PDF or an image of up to 10 MB, and the microphone dictates where the
 * browser can record: the platform turns the recording into text. The send button counts the annotations and the ticked tasks that leave with the
 * message.
 */
const meta = {
  title: "Chat/Message box/Composer",
  component: Composer,
  args: {
    agent: storyConversation,
    agentName: AGENT_NAME,
    content: "",
    isBusy: false,
    annotationCount: 0,
    taskCount: 0,
    onContentChange: fn(),
    onSend: fn(),
  },
  // The browser's recorder shows a microphone or not: the stories decide, with a fake one.
  beforeEach: () => removeMicrophone(),
  render: (args) => <ControlledComposer key={args.content} {...args} />,
} satisfies Meta<typeof Composer>

export default meta
type Story = StoryObj<typeof meta>

/** An empty box: the keys to send and to start a line stand in place of a placeholder. */
export const Empty: Story = {}

/** A message being written: the send button turns on. */
export const WithText: Story = {
  args: { content: "Which plan should I pick for a team of five?" },
}

/** A passage between backticks shows as a chip, and leaves as the same text. */
export const WithInlineCode: Story = {
  args: { content: "Where do I find the `Billing` tab and the `plan_id` field?" },
}

/** A message of several lines, which Shift+Enter starts. */
export const Multiline: Story = {
  args: {
    content:
      "I have three questions:\n1. How much is the Pro plan?\n2. Can I pause it?\n3. Is there a yearly price?",
  },
}

/** A long message: the box grows to its highest, then scrolls. */
export const LongText: Story = {
  args: {
    content: Array.from(
      { length: 16 },
      (_, line) => `Line ${line + 1}: a question about the plans and the seats of a growing team.`,
    ).join("\n"),
  },
}

/** A reply is on its way: the message waits, the send button and the paperclip are off. */
export const Busy: Story = {
  args: { isBusy: true, content: "And can I pay every year?" },
}

/** Two annotations of the replies leave with the message, which may then be empty. */
export const WithAnnotations: Story = {
  args: { annotationCount: 2 },
}

/** One annotation: the count reads in the singular in the button's name. */
export const WithOneAnnotation: Story = {
  args: { annotationCount: 1 },
}

/** Three tasks of a reply the person ticked or unticked leave with the message. */
export const WithChangedTasks: Story = {
  args: { taskCount: 3 },
}

/** Annotations and ticked tasks together: two counts on the send button. */
export const WithAnnotationsAndTasks: Story = {
  args: { annotationCount: 2, taskCount: 3, content: "Here are my notes." },
}

/** What the conversation adds after the paperclip, such as the navigator of its messages. */
export const WithNavigation: Story = {
  args: {
    navigation: (
      <InputGroupButton
        size="icon-sm"
        variant="ghost"
        className="rounded-full text-muted-foreground"
        aria-label="Go to a message"
      >
        <ListIcon aria-hidden />
      </InputGroupButton>
    ),
  },
}

/** A setting of the next message, joined to the send button as one pill (`toolbar`). */
export const WithToolbar: Story = {
  args: {
    content: "Which plan should I pick?",
    toolbar: (
      <Button variant="outline" size="sm" type="button">
        Version 3
        <ChevronDownIcon data-icon="inline-end" aria-hidden />
      </Button>
    ),
  },
}

/** The joined setting while a reply is on its way. */
export const WithToolbarBusy: Story = {
  args: { ...WithToolbar.args, isBusy: true },
}

/** An effect the page draws over the box (`decoration`), here a ring. */
export const WithDecoration: Story = {
  args: {
    decoration: ({ isBusy }) => (
      <span
        aria-hidden
        className={
          isBusy
            ? "pointer-events-none absolute inset-0 animate-pulse rounded-[inherit] ring-2 ring-primary"
            : "pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-primary/30"
        }
      />
    ),
  },
}

/** The same effect while a reply is on its way: it follows `isBusy`. */
export const WithDecorationBusy: Story = {
  args: { ...WithDecoration.args, isBusy: true },
}

/** The file input of the box, which the paperclip opens. */
function fileInputOf(canvasElement: HTMLElement): HTMLInputElement {
  const input = canvasElement.querySelector<HTMLInputElement>('input[type="file"]')
  if (!input) throw new Error("The box has no file input")
  return input
}

/** A user that picks any file, as the picker's filter would not stop a drop or another browser. */
const anyFileUser = userEvent.setup({ applyAccept: false })

/** A PDF is attached: its name shows above the text, with a button that removes it. */
export const FileAttached: Story = {
  args: { content: "Here is my invoice." },
  play: async ({ canvasElement }) => {
    const file = new File(["%PDF-1.4"], "invoice-2024-03.pdf", { type: "application/pdf" })
    await anyFileUser.upload(fileInputOf(canvasElement), file)
    await expect(await within(canvasElement).findByText("invoice-2024-03.pdf")).toBeVisible()
  },
}

/** A file whose name is too long for the box: it is cut with an ellipsis. */
export const FileWithLongName: Story = {
  play: async ({ canvasElement }) => {
    const file = new File(
      ["%PDF-1.4"],
      "a-very-long-file-name-for-the-yearly-invoice-of-the-team-plan-with-every-seat-listed.pdf",
      { type: "application/pdf" },
    )
    await anyFileUser.upload(fileInputOf(canvasElement), file)
  },
}

/** A file of a type the agent cannot read: a toast says which ones it takes. */
export const FileOfWrongType: Story = {
  play: async ({ canvasElement }) => {
    const file = new File(["plain text"], "notes.txt", { type: "text/plain" })
    await anyFileUser.upload(fileInputOf(canvasElement), file)
  },
}

/** A file over 10 MB: a toast gives the largest size. */
export const FileTooLarge: Story = {
  play: async ({ canvasElement }) => {
    const file = new File([new Uint8Array(11 * 1024 * 1024)], "scan.png", { type: "image/png" })
    await anyFileUser.upload(fileInputOf(canvasElement), file)
  },
}

/** An empty file: a toast says so. */
export const FileEmpty: Story = {
  play: async ({ canvasElement }) => {
    const file = new File([], "empty.pdf", { type: "application/pdf" })
    await anyFileUser.upload(fileInputOf(canvasElement), file)
  },
}

/** Enter sends the message, which the box clears at once (see `onSend` in the Actions). */
export const SendWithEnter: Story = {
  play: async ({ args, canvasElement }) => {
    const box = await within(canvasElement).findByRole("textbox", { name: /Helpful Assistant/ })
    await userEvent.click(box)
    await userEvent.paste("Which plan should I pick?")
    await userEvent.keyboard("{Enter}")
    await waitFor(() => expect(args.onSend).toHaveBeenCalled())
  },
}

/** The browser can record: a microphone shows before the send button. */
export const DictationAvailable: Story = {
  beforeEach: () => installFakeMicrophone(),
}

/** The person speaks: a stop button pulses next to the time of the recording. */
export const DictationRecording: Story = {
  args: { content: "Hello." },
  beforeEach: () => installFakeMicrophone(),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Dictate your message" }))
    await expect(await canvas.findByRole("button", { name: "Stop the dictation" })).toBeVisible()
    await expect(canvas.getByRole("timer")).toBeVisible()
  },
}

/**
 * The person stops: the button waits while the platform reads the recording, then the text joins
 * what was written.
 */
export const DictationTranscribed: Story = {
  args: { content: "Hello." },
  beforeEach: () => installFakeMicrophone(),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Dictate your message" }))
    await userEvent.click(await canvas.findByRole("button", { name: "Stop the dictation" }))
    await expect(
      await canvas.findByRole("button", { name: "Writing what you said" }),
    ).toBeDisabled()
    await waitFor(() => expect(canvas.getByText(`Hello. ${DICTATED_TEXT}`)).toBeVisible(), {
      timeout: 3000,
    })
  },
}

/** The browser refuses the microphone: a toast with the app's text says so. */
export const DictationRefused: Story = {
  beforeEach: () => installFakeMicrophone("refused"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Dictate your message" }))
  },
}

/** The box on a phone. */
export const OnAPhone: Story = {
  args: { content: "Which plan should I pick?", annotationCount: 1 },
  globals: { viewport: { value: "iphone14", isRotated: false } },
}
