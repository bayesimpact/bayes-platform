import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { fn } from "storybook/test"
import { Markdown, type MarkdownProps } from "../components/Markdown"
import { CODE_REPLY, RICH_REPLY, TASKS_REPLY } from "./story-data"

/**
 * The text with its tasks ticked as the person ticks them: the page keeps the states, as the
 * conversation does until the next message leaves.
 */
function TickableMarkdown(props: MarkdownProps) {
  const [taskStates, setTaskStates] = useState<ReadonlyMap<number, boolean>>(new Map())
  return (
    <Markdown
      {...props}
      taskStates={taskStates}
      onTaskToggle={(task) => {
        setTaskStates((current) => new Map(current).set(task.item, task.isChecked))
        props.onTaskToggle?.(task)
      }}
    />
  )
}

/**
 * An agent's text, rendered from Markdown with Streamdown: headings, lists, tables, quotes, links
 * in a new tab, images as links, task lists as checkboxes, and code blocks highlighted by the
 * shadcn Code Block.
 */
const meta = {
  title: "Chat/Markdown/Markdown",
  component: Markdown,
  args: { children: RICH_REPLY, isStreaming: false },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-3xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Markdown>

export default meta
type Story = StoryObj<typeof meta>

/** A reply that uses most blocks at once. */
export const RichReply: Story = {}

/** Plain paragraphs, with bold, italic, strikethrough and a line break. */
export const Paragraphs: Story = {
  args: {
    children:
      "The Pro plan costs **$20 a month**. It adds *priority support* and ~~a fax line~~.\n\nEach plan renews every month.  \nYou can change it at any time.",
  },
}

/** The six levels of heading. */
export const Headings: Story = {
  args: {
    children:
      "# Plans\n\n## Pro plan\n\n### Seats\n\n#### Billing\n\n##### Invoices\n\n###### Refunds\n\nThe text under the headings.",
  },
}

/** Ordered, unordered and nested lists. */
export const Lists: Story = {
  args: {
    children: `What each plan includes:

- Free
  - One seat
  - Community support
- Pro
  - Five seats
  - Priority support

How to upgrade:

1. Open the Billing tab.
2. Pick a plan.
   1. Monthly
   2. Yearly
3. Confirm.`,
  },
}

/** A table, aligned left, center and right. */
export const Table: Story = {
  args: {
    children: `| Plan | Seats | Price |
| :--- | :---: | ---: |
| Free | 1 | $0 |
| Pro | 5 | $20 |
| Team | 20 | $50 |
| Enterprise | Unlimited | On request |`,
  },
}

/** A quote, and a quote holding a list. */
export const Blockquote: Story = {
  args: {
    children:
      "> A yearly plan costs two months less.\n\n> Before you cancel:\n> - Download your invoices\n> - Tell your team",
  },
}

/** Links open in a new tab, and an address alone becomes a link too. */
export const Links: Story = {
  args: {
    children:
      "Read the [pricing page](https://example.org/pricing) or write to support at https://example.org/support.",
  },
}

/** An image shows as a link the person opens, never loaded on its own. */
export const Image: Story = {
  args: {
    children: "Here is the chart: ![Plan comparison](https://placehold.co/800x450.png)",
  },
}

/** An image with no text names itself "Image". */
export const ImageWithoutAlt: Story = {
  args: { children: "![](https://placehold.co/800x450.png)" },
}

/** Inline code, in a chip. */
export const InlineCode: Story = {
  args: { children: "Set the `plan_id` field to `pro`, then call `updatePlan()`." },
}

/** A code block, highlighted, with its language and a copy button. */
export const CodeBlock: Story = {
  args: { children: CODE_REPLY },
}

/** Code blocks in several languages, and one with no language, which reads "text". */
export const CodeBlocksInSeveralLanguages: Story = {
  args: {
    children: `\`\`\`python
plans = {"free": 0, "pro": 20}
print(plans["pro"])
\`\`\`

\`\`\`bash
curl https://api.example.org/v1/plans
\`\`\`

\`\`\`sql
SELECT name, price FROM plans WHERE seats >= 5;
\`\`\`

\`\`\`yaml
plan: pro
seats: 5
\`\`\`

\`\`\`
A block with no language.
\`\`\``,
  },
}

/** A horizontal rule between two parts. */
export const HorizontalRule: Story = {
  args: { children: "Monthly plans renew each month.\n\n---\n\nYearly plans renew each year." },
}

/** A task list read only (no `onTaskToggle`): the boxes show as the text says. */
export const TaskListReadOnly: Story = {
  args: { children: TASKS_REPLY },
}

/** The person can tick the tasks (`onTaskToggle`): see each tick in the Actions. */
export const TaskListTickable: Story = {
  args: { children: TASKS_REPLY, onTaskToggle: fn() },
  render: (args) => <TickableMarkdown {...args} />,
}

/** The person's ticks win over what the text says (`taskStates`): tasks 1 and 2 ticked, 3 not. */
export const TaskStates: Story = {
  args: {
    children: TASKS_REPLY,
    taskStates: new Map([
      [1, true],
      [2, true],
      [3, false],
    ]),
    onTaskToggle: fn(),
  },
}

/** A reply still streaming (`isStreaming`): an unclosed bold renders as it will end. */
export const StreamingText: Story = {
  args: { isStreaming: true, children: "The Pro plan costs **$20 a month. It adds" },
}

/** A code block whose closing fence has not come yet: no copy until it ends. */
export const StreamingCodeFence: Story = {
  args: {
    isStreaming: true,
    children:
      'Call the API:\n\n```typescript\nconst response = await fetch("https://api.example.org/v1/plans")\nconst plans = await',
  },
}

/** A table still streaming: its rows show as they come. */
export const StreamingTable: Story = {
  args: {
    isStreaming: true,
    children: "| Plan | Seats | Price |\n| --- | --- | --- |\n| Free | 1 | $0 |\n| Pro | 5 |",
  },
}

/** A list still streaming. */
export const StreamingList: Story = {
  args: {
    isStreaming: true,
    children: "How to upgrade:\n\n1. Open the Billing tab.\n2. Pick a",
  },
}
