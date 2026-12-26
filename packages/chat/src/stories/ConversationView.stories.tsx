import { Button, buttonVariants } from "@bayes-platform/app-ui/components/button"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import { TOOL_NAMES } from "@bayes-platform/chat-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { BrainIcon, ChevronDownIcon, EllipsisIcon, PinIcon } from "lucide-react"
import { useState } from "react"
import { expect, fireEvent, userEvent, within } from "storybook/test"
import { ConversationView, type ConversationViewProps } from "../components/ConversationView"
import { apiError, mockRoute, mockStreamRoute } from "../test/mock-route"
import { testRoutes } from "../test/test-chat"
import { ConversationFrame } from "./ConversationFrame"
import { chatStory } from "./story-api"
import {
  AGENT_NAME,
  appReplyDto,
  BROKEN_APP_HTML,
  buildForm,
  CODE_REPLY,
  followUpQuestions,
  LONG_USER_MESSAGE,
  quotingMessage,
  RICH_REPLY,
  releaseNotesAppHtml,
  replyDto,
  SHORT_REPLY,
  sampleConversation,
  sampleSources,
  storyConversation,
  storyNow,
  TASKS_REPLY,
  tickingMessage,
  toolCall,
  userDto,
} from "./story-data"

/**
 * The whole conversation, as an app mounts it, under a side panel host: the messages in a
 * scroller that follows the reply, the message box under it, the side panel's button in the bar
 * above, whose menus open the forms, the chat's panels and the app's as tabs of the side panel,
 * and what the app adds through the props. Each message sent gets the same short reply from the
 * mocked agent.
 */
const meta = {
  title: "Chat/Conversation/ConversationView",
  component: ConversationView,
  parameters: { layout: "fullscreen", ...chatStory({ messages: sampleConversation }) },
  decorators: [
    (Story) => (
      <ConversationFrame>
        <Story />
      </ConversationFrame>
    ),
  ],
  args: {
    conversation: storyConversation,
    agentName: AGENT_NAME,
    forms: [],
    newConversationLink: (
      <a href="#new" className={buttonVariants({ variant: "outline", size: "sm" })}>
        New conversation
      </a>
    ),
    hasSourcesTool: true,
  },
} satisfies Meta<typeof ConversationView>

export default meta
type Story = StoryObj<typeof meta>

/** A conversation of two exchanges: a rich reply, then tasks with sources, resources and questions. */
export const Default: Story = {}

/** A new conversation: the greeting question, and the box to write the first message. */
export const Empty: Story = {
  parameters: chatStory({ messages: () => [] }),
}

/** The messages load: the skeleton of the conversation stands in their place. */
export const Loading: Story = {
  parameters: chatStory({
    handlers: () => [
      mockRoute(testRoutes.conversation.getMessages, () => new Promise<never>(() => {})),
    ],
  }),
}

/**
 * The platform runs no audio server: neither the microphone of the box nor the button that reads
 * a reply aloud shows.
 */
export const WithoutVoice: Story = {
  parameters: chatStory({
    handlers: () => [
      mockRoute(testRoutes.conversation.getSpeechAvailability, () => ({
        dictation: false,
        readAloud: false,
      })),
    ],
  }),
}

/** The project hides the sources of a reply (no `sources-tool` feature). */
export const WithoutSources: Story = {
  args: { hasSourcesTool: false },
}

/** A long conversation of five exchanges, with headings, tables, code and a long message. */
export const LongConversation: Story = {
  parameters: chatStory({
    messages: () => [
      ...sampleConversation(),
      userDto(5, "Can I call the API to list the plans?"),
      replyDto(6, CODE_REPLY),
      userDto(7, LONG_USER_MESSAGE),
      replyDto(8, RICH_REPLY),
      userDto(9, "Thank you!"),
      replyDto(10, "You are welcome. Ask me anything else about the plans."),
    ],
  }),
}

/** The person quoted passages of a reply in their message: chips, and numbers in the reply. */
export const QuotedPassages: Story = {
  parameters: chatStory({
    messages: () => [
      userDto(1, "Which plan should I pick?"),
      replyDto(2, SHORT_REPLY),
      userDto(3, quotingMessage("00000000-0000-4000-8000-000000000002")),
      replyDto(4, "The price is per account, whatever the size of the team."),
    ],
  }),
}

/** The person ticked tasks of a reply: their message lists them, and the reply keeps the ticks. */
export const TickedTasks: Story = {
  parameters: chatStory({
    messages: () => [
      userDto(1, "How do I move to the Pro plan?"),
      replyDto(2, TASKS_REPLY),
      userDto(3, tickingMessage("00000000-0000-4000-8000-000000000002")),
      replyDto(4, "Well done. Check your payment method next."),
    ],
  }),
}

/** The person selected a passage of a reply: a box offers to copy or annotate it. */
export const PassageSelected: Story = {
  parameters: chatStory({
    messages: () => [userDto(1, "Which plan should I pick?"), replyDto(2, SHORT_REPLY)],
  }),
  play: async ({ canvasElement }) => {
    const passage = await within(canvasElement).findByText(/The Pro plan costs/)
    const text = passage.firstChild
    if (!text) throw new Error("The reply has no text")
    const range = document.createRange()
    range.setStart(text, 4)
    range.setEnd(text, 12)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    fireEvent.mouseUp(passage)
  },
}

/** The last reply suggests the most questions an agent allows, four. */
export const FollowUpQuestions: Story = {
  parameters: chatStory({
    messages: () => [
      userDto(1, "Which plan should I pick?"),
      replyDto(2, SHORT_REPLY, {
        toolCalls: [
          toolCall(TOOL_NAMES.suggestFollowUpQuestions, { questions: followUpQuestions }),
        ],
      }),
    ],
  }),
}

/** The server still writes the last reply, which another tab started: it shows as being written. */
export const ReplyBeingWritten: Story = {
  parameters: chatStory({
    messages: () => [
      userDto(1, "Which plan should I pick?"),
      replyDto(2, "The Pro plan costs $20 a month. It adds", {
        status: "streaming",
        createdAt: storyNow(),
        toolCalls: [toolCall(TOOL_NAMES.lookupKnowledgeBase)],
      }),
    ],
  }),
}

/** A reply the server marked as interrupted: the person can send the message again. */
export const ReplyInterrupted: Story = {
  parameters: chatStory({
    messages: () => [
      userDto(1, "Which plan should I pick?"),
      replyDto(2, "The Pro plan costs $20 a month. It adds", { status: "aborted" }),
    ],
  }),
}

/** A reply that failed on the server, with its reason, and the button to try again. */
export const ReplyFailed: Story = {
  parameters: chatStory({
    messages: () => [
      userDto(1, "Which plan should I pick?"),
      replyDto(2, "The model is overloaded", { status: "error" }),
    ],
  }),
}

/** The agent fails the reply to the message the story sends, with the server's reason. */
export const ReplyFailsWhenSent: Story = {
  parameters: chatStory({
    messages: () => [],
    handlers: () => [
      mockStreamRoute(testRoutes.conversation.streamReply, () => [
        { thrownError: "The model is overloaded" },
      ]),
    ],
  }),
  play: async ({ canvasElement }) => {
    const box = await within(canvasElement).findByRole("textbox", { name: /Helpful Assistant/ })
    await userEvent.click(box)
    await userEvent.paste("Hello")
    await userEvent.keyboard("{Enter}")
  },
}

/**
 * The retention rule erased the conversation while the page was open: the message the story sends
 * is refused, and the app's link to a new conversation takes the place of the retry.
 */
export const ConversationExpired: Story = {
  parameters: chatStory({
    handlers: () => [
      mockStreamRoute(testRoutes.conversation.streamReply, () => apiError(410, "Session expired")),
    ],
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const box = await canvas.findByRole("textbox", { name: /Helpful Assistant/ })
    await userEvent.click(box)
    await userEvent.paste("Hello")
    await userEvent.keyboard("{Enter}")
    await expect(await canvas.findByText(/This conversation has expired/)).toBeVisible()
    await expect(canvas.getByRole("link", { name: "New conversation" })).toBeVisible()
    await expect(canvas.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument()
  },
}

/** The person sends a message: it shows at once, then the reply streams word by word. */
export const SendAMessage: Story = {
  parameters: chatStory({ messages: () => [] }),
  play: async ({ canvasElement }) => {
    const box = await within(canvasElement).findByRole("textbox", { name: /Helpful Assistant/ })
    await userEvent.click(box)
    await userEvent.paste("Which plan should I pick?")
    await userEvent.keyboard("{Enter}")
    await expect(await within(canvasElement).findByText("Which plan should I pick?")).toBeVisible()
  },
}

/** A reply shows an MCP App, which renders in its sandbox and can propose a message. */
export const McpApp: Story = {
  parameters: chatStory({
    messages: () => [userDto(1, "What changed lately?"), appReplyDto(2)],
    appsHtml: () => [releaseNotesAppHtml],
  }),
}

/** The app of a reply cannot render: the reply shows the tool's text in its place. */
export const McpAppFails: Story = {
  parameters: chatStory({
    messages: () => [userDto(1, "What changed lately?"), appReplyDto(2, ".")],
    appsHtml: () => [{ ...releaseNotesAppHtml, html: BROKEN_APP_HTML }],
  }),
}

/** The API sends no HTML for the app of a reply: the reply shows the tool's text. */
export const McpAppWithoutHtml: Story = {
  parameters: chatStory({
    messages: () => [userDto(1, "What changed lately?"), appReplyDto(2, ".")],
    appsHtml: () => [],
  }),
}

/**
 * The agent fills in a form: the side panel's menus offer the panel of the answers, named as the
 * form stands.
 */
export const FormInProgress: Story = {
  args: { forms: [buildForm()] },
}

/** The form is concluded: the side panel's menus say so. */
export const FormConcluded: Story = {
  args: { forms: [buildForm({ status: "concluded" })] },
}

/** Two agents fill in a form each: the panel names each agent. */
export const FormsOfTwoAgents: Story = {
  args: {
    forms: [
      buildForm(),
      buildForm({
        agentId: "4fc27a8e-5b6d-4c9e-8f0a-1b2c3d4e5f60",
        agentName: "Billing Specialist",
        status: "concluded",
        state: { plan: "Team", seats: 12 },
      }),
    ],
  },
}

/** The forms panel open beside the conversation, which the bar's side panel button opens. */
export const FormsPanelOpen: Story = {
  args: { forms: [buildForm()] },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body)
    await userEvent.click(await page.findByRole("button", { name: "Show the side panel" }))
    await expect(await page.findByRole("tab", { name: "Form in progress" })).toBeVisible()
  },
}

/** A resource of a reply open in the side panel. */
export const ResourcePanelOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("link", { name: /Pricing page/ }))
  },
}

/** What the app adds in the bar above the conversation (`headerStart`, `headerEnd`). */
export const HeaderStartAndEnd: Story = {
  args: {
    forms: [buildForm()],
    headerStart: (
      <Button variant="ghost" size="sm">
        <BrainIcon data-icon="inline-start" aria-hidden />
        Memory
      </Button>
    ),
    headerEnd: (
      <Button variant="ghost" size="icon-sm" aria-label="More actions">
        <EllipsisIcon aria-hidden />
      </Button>
    ),
  },
}

/**
 * The app's own panel beside the conversation (`sidePanel`), a tab of the side panel beside the
 * chat's: the forms open beside it, and close none.
 */
export const OwnerSidePanel: Story = {
  args: { forms: [buildForm()] },
  render: (args) => <ConversationWithOwnerPanel {...args} />,
}

function ConversationWithOwnerPanel(args: ConversationViewProps) {
  const [isOpen, setIsOpen] = useState(true)
  return (
    <ConversationView
      {...args}
      headerStart={
        <Button variant="ghost" size="sm" onClick={() => setIsOpen((current) => !current)}>
          <PinIcon data-icon="inline-start" aria-hidden />
          Notes
        </Button>
      }
      sidePanel={
        isOpen ? (
          <SidePanel id="notes" title="Notes" onClose={() => setIsOpen(false)}>
            <p className="text-sm">The app's own panel, a tab beside the chat's.</p>
          </SidePanel>
        ) : null
      }
    />
  )
}

/** A setting of the next message, joined to the send button (`composerToolbar`). */
export const ComposerToolbar: Story = {
  args: {
    composerToolbar: (
      <Button variant="outline" size="sm" type="button">
        Version 3
        <ChevronDownIcon data-icon="inline-end" aria-hidden />
      </Button>
    ),
  },
}

/** An effect drawn over the message box, which follows whether a reply is on its way. */
export const ComposerDecoration: Story = {
  args: {
    composerDecoration: ({ isBusy }) => (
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

/** What the app adds to each reply, between its resources and its sources. */
export const ReplyExtras: Story = {
  args: {
    renderReplyExtras: (message) =>
      message.role === "assistant" ? (
        <p className="rounded-lg border bg-muted px-3 py-2 text-sm">
          The app adds this under each reply.
        </p>
      ) : null,
  },
}

/** What the app adds at the start of a reply's actions, before the copy button. */
export const ReplyActions: Story = {
  args: {
    renderReplyActions: () => (
      <Button variant="ghost" size="icon-sm" aria-label="Pin the reply">
        <PinIcon aria-hidden />
      </Button>
    ),
  },
}

/** The sources of a reply, opened: each document with the passages it cited. */
export const SourcesOpen: Story = {
  parameters: chatStory({
    messages: () => [
      userDto(1, "Which plan should I pick?"),
      replyDto(2, SHORT_REPLY, {
        toolCalls: [toolCall(TOOL_NAMES.sources, { sources: sampleSources })],
      }),
    ],
  }),
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole("button", { name: /3 sources/ }))
  },
}
