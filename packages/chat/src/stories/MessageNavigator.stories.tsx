import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"
import { MessageNavigator } from "../components/MessageNavigator"
import { NavigatorStage } from "./NavigatorStage"
import {
  conversationOf,
  MANY_QUESTIONS,
  messagesOfEveryKind,
  TWO_QUESTIONS,
} from "./navigator-data"

/**
 * The navigator of a conversation, in the bar of its message box: a button that lists the
 * person's messages, with a search, and scrolls the conversation to the one picked. It shows from
 * the second message of the person on.
 */
const meta = {
  title: "Chat/Conversation/MessageNavigator",
  component: MessageNavigator,
  args: { messages: conversationOf(TWO_QUESTIONS) },
  render: (args) => (
    <NavigatorStage messages={args.messages}>
      <MessageNavigator {...args} />
      <span className="text-xs text-muted-foreground">The bar of the message box</span>
    </NavigatorStage>
  ),
} satisfies Meta<typeof MessageNavigator>

export default meta
type Story = StoryObj<typeof meta>

/** Two messages of the person, the fewest it needs: the button shows in the bar. */
export const Default: Story = {}

/** One message of the person: below its minimum, the navigator shows nothing. */
export const BelowMinimum: Story = {
  args: { messages: conversationOf(TWO_QUESTIONS.slice(0, 1)) },
}

/** The person opened the list: their messages, the one the conversation shows marked. */
export const Open: Story = {
  args: { messages: conversationOf(MANY_QUESTIONS) },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Jump to a message" }))
  },
}

/** A search keeps the messages whose text holds it, whatever its case. */
export const Search: Story = {
  args: { messages: conversationOf(MANY_QUESTIONS) },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Jump to a message" }))
    const page = within(canvasElement.ownerDocument.body)
    await userEvent.type(await page.findByPlaceholderText("Search questions…"), "PLAN")
  },
}

/** A search that finds nothing says so. */
export const SearchFindsNothing: Story = {
  args: { messages: conversationOf(MANY_QUESTIONS) },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Jump to a message" }))
    const page = within(canvasElement.ownerDocument.body)
    await userEvent.type(await page.findByPlaceholderText("Search questions…"), "refund")
    // The popover fades in: the text is there before it shows.
    await page.findByText("No matching question", {}, { timeout: 5000 })
  },
}

/** A pick scrolls the conversation to that message and closes the list. */
export const JumpToAMessage: Story = {
  args: { messages: conversationOf(MANY_QUESTIONS) },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Jump to a message" }))
    const page = within(canvasElement.ownerDocument.body)
    await userEvent.click(await page.findByRole("option", { name: /pause my plan/ }))
  },
}

/**
 * Each message's line comes from what it holds: a quoted passage and code as plain text, a file
 * alone by its name, ticked tasks alone by their text. A message with nothing to name it is left
 * out.
 */
export const LinesOfEveryKind: Story = {
  args: { messages: messagesOfEveryKind() },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Jump to a message" }))
  },
}
