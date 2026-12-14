import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, userEvent, within } from "storybook/test"
import { MessageNavigatorList } from "../components/MessageNavigatorList"
import { navigatorEntriesOf } from "../message-navigator"
import { NavigatorStage } from "./NavigatorStage"
import { conversationOf, MANY_QUESTIONS, TWO_QUESTIONS } from "./navigator-data"

const manyMessages = conversationOf(MANY_QUESTIONS)

/**
 * The list of the navigator, as its popover shows it: the person's messages, a search on their
 * text, and a mark on the one the conversation shows. It reads the conversation's scroller, drawn
 * above it here.
 */
const meta = {
  title: "Chat/Conversation/MessageNavigatorList",
  component: MessageNavigatorList,
  args: { entries: navigatorEntriesOf(manyMessages), onJump: fn() },
  render: (args) => (
    <NavigatorStage messages={manyMessages}>
      <div className="w-72 rounded-lg border bg-popover">
        <MessageNavigatorList {...args} />
      </div>
    </NavigatorStage>
  ),
} satisfies Meta<typeof MessageNavigatorList>

export default meta
type Story = StoryObj<typeof meta>

/** Every message of the person; the one the scroller shows is marked, in bold. */
export const Default: Story = {}

/** Two entries, the fewest the navigator shows. */
export const TwoEntries: Story = {
  args: { entries: navigatorEntriesOf(conversationOf(TWO_QUESTIONS)) },
}

/** A long line is cut at the width of the list. */
export const LongLines: Story = {
  args: {
    entries: [
      {
        id: "long-1",
        label:
          "What happens to my invoices when I upgrade in the middle of the month, and do I get a credit for the days I already paid?",
      },
      { id: "long-2", label: "Can I pay by bank transfer?" },
    ],
  },
}

/** The search narrows the list to the messages that hold it. */
export const Search: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.type(within(canvasElement).getByPlaceholderText("Search questions…"), "plan")
  },
}

/** A search that finds nothing says so. */
export const SearchFindsNothing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.type(canvas.getByPlaceholderText("Search questions…"), "refund")
    await expect(
      await canvas.findByText("No matching question", {}, { timeout: 5000 }),
    ).toBeVisible()
  },
}

/** No entry at all reads as a search that finds nothing. */
export const NoEntries: Story = {
  args: { entries: [] },
}

/** A pick calls `onJump` with the message's id. */
export const Pick: Story = {
  play: async ({ args, canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("option", { name: /How do I cancel/ }))
    await expect(args.onJump).toHaveBeenCalled()
  },
}
