import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fireEvent, fn, userEvent, within } from "storybook/test"
import { PASSAGE_REPLY_TEXT } from "./passage-data"
import { QuoteReplyStage, type QuoteReplyStageProps } from "./QuoteReplyStage"

/**
 * Selects a passage of the reply, as the mouse does, and lets the mouse button come up: the box
 * opens on it.
 */
async function selectPassage(canvasElement: HTMLElement, passage: string) {
  const paragraph = await within(canvasElement).findByText(/The Pro plan costs/)
  const text = paragraph.firstChild
  if (!text) throw new Error("The reply has no text")
  const start = PASSAGE_REPLY_TEXT.indexOf(passage)
  const range = document.createRange()
  range.setStart(text, start)
  range.setEnd(text, start + passage.length)
  window.getSelection()?.removeAllRanges()
  window.getSelection()?.addRange(range)
  fireEvent.mouseUp(paragraph)
}

/** The page, where the box opens, outside the story's frame. */
const pageOf = (canvasElement: HTMLElement) => within(canvasElement.ownerDocument.body)

/**
 * Selecting a passage of a reply opens a small box beside it, which offers to copy or annotate
 * it. To annotate, the person writes a note, and the passage stays highlighted with its number
 * while they annotate others; a click on one opens its note again. Select any passage of the
 * reply to try it.
 */
const meta = {
  title: "Chat/Conversation/QuoteReplyPopover",
  render: (args) => <QuoteReplyStage {...args} />,
  args: {
    initialNotes: [],
    firstNumber: 1,
    onSave: fn(),
    onReplyClick: fn(),
  },
} satisfies Meta<QuoteReplyStageProps>

export default meta
type Story = StoryObj<typeof meta>

/** A reply with no annotation yet: select a passage to open the box. */
export const Default: Story = {}

/** The person selected a passage: the box offers to copy it or annotate it. */
export const PassageSelected: Story = {
  play: async ({ canvasElement }) => {
    await selectPassage(canvasElement, "priority support")
    await pageOf(canvasElement).findByRole("button", { name: "Annotate" })
  },
}

/** The person copied the passage: the button says so a moment. */
export const PassageCopied: Story = {
  play: async ({ canvasElement }) => {
    await selectPassage(canvasElement, "priority support")
    await userEvent.click(await pageOf(canvasElement).findByRole("button", { name: "Copy" }))
  },
}

/** The person chose to annotate: the passage turns yellow, and the note waits for its text. */
export const NoteOpen: Story = {
  play: async ({ canvasElement }) => {
    await selectPassage(canvasElement, "priority support")
    await userEvent.click(await pageOf(canvasElement).findByRole("button", { name: "Annotate" }))
  },
}

/**
 * The person wrote a note. Enter keeps it: the box closes, the passage gets its number, and the
 * focus goes back to the message box.
 */
export const NoteWritten: Story = {
  play: async ({ canvasElement }) => {
    await selectPassage(canvasElement, "priority support")
    const page = pageOf(canvasElement)
    await userEvent.click(await page.findByRole("button", { name: "Annotate" }))
    await userEvent.type(
      await page.findByRole("textbox", { name: "Your note on this passage" }),
      "How fast is it?",
    )
  },
}

/** Annotations wait for the next message: each passage highlighted, with its number. */
export const SavedAnnotations: Story = {
  args: {
    initialNotes: [
      { passage: "Pro plan", note: "Is it the same price for a team?" },
      { passage: "priority support", note: "How fast is it?" },
      { passage: "Billing tab", note: "Where is it?" },
    ],
  },
}

/**
 * The numbers go on after the passages the conversation's messages already quote: here three
 * passages were quoted before.
 */
export const NumbersAfterQuotedPassages: Story = {
  args: {
    initialNotes: [{ passage: "Pro plan", note: "Is it the same price for a team?" }],
    firstNumber: 4,
  },
}

/** A click on a number opens its note again, with a button that removes the annotation. */
export const EditAnnotation: Story = {
  args: SavedAnnotations.args,
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole("button", { name: "Edit annotation 2" }),
    )
  },
}

/** A click on the reply off the annotations calls `onReplyClick`, as on a passage a message quoted. */
export const ReplyClick: Story = {
  play: async ({ args, canvasElement }) => {
    const paragraph = await within(canvasElement).findByText(/The Pro plan costs/)
    fireEvent.mouseDown(paragraph)
    fireEvent.mouseUp(paragraph, { clientX: 10, clientY: 10 })
    await expect(args.onReplyClick).toHaveBeenCalled()
  },
}
