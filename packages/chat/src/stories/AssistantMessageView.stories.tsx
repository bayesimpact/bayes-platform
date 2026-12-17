import { Button } from "@bayes-platform/app-ui/components/button"
import { TOOL_NAMES } from "@bayes-platform/chat-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { BookmarkIcon, PinIcon } from "lucide-react"
import { fn } from "storybook/test"
import type { ChatMessage } from "../chat-messages"
import { AssistantMessageView } from "../components/AssistantMessageView"
import { renderOnStage, stage } from "./message-stage-render"
import { idleTaskChecks, noAppsHtml, stageArgTypes } from "./stage-defaults"
import {
  appReplyDto,
  BROKEN_APP_HTML,
  buildReply,
  buildUserMessage,
  CODE_REPLY,
  chatMessageOf,
  followUpQuestions,
  RICH_REPLY,
  releaseNotesAppHtml,
  SHORT_REPLY,
  sampleResources,
  sampleSources,
  storyConversation,
  storyId,
  storyNow,
  TASKS_REPLY,
  tickingMessage,
} from "./story-data"

/** Thirty-one minutes: past it, a reply the server still marks as streaming is interrupted. */
const STALE_IN_MILLISECONDS = 31 * 60_000

/** A reply the agent is still writing, as it streams: started now. */
const writing = (overrides: Partial<ChatMessage>) =>
  buildReply("", { status: "streaming", createdAt: storyNow(), ...overrides })

/** A reply that failed, from what the app or the server said. */
const failed = (overrides: Partial<ChatMessage>) =>
  buildReply("", { status: "error", ...overrides })

/** A reply that shows the release notes app, with its own text. */
const appReply = (content?: string) => chatMessageOf(appReplyDto(100, content))

/**
 * A reply of the agent: its steps, its text, then what came with it (MCP App cards, resources,
 * what the app adds, sources, the questions to send next), and its actions on hover: copy, a
 * thumbs-up, a report of a problem and its time.
 */
const meta = {
  title: "Chat/Reply/AssistantMessageView",
  component: AssistantMessageView,
  argTypes: stageArgTypes,
  args: {
    conversation: storyConversation,
    message: buildReply(SHORT_REPLY),
    now: storyNow(),
    hasSourcesTool: true,
    appsHtml: noAppsHtml,
    onAppMessage: fn(),
    onOpenResource: fn(),
    taskChecks: idleTaskChecks,
    followUpQuestions: [],
    onFollowUpQuestion: fn(),
    isReadOnly: false,
  },
  render: renderOnStage(AssistantMessageView),
} satisfies Meta<typeof AssistantMessageView>

export default meta
type Story = StoryObj<typeof meta>

/** A short reply, settled: hover it for its actions. */
export const Completed: Story = {}

/** A reply in Markdown: headings, a table, lists, a quote, a link and code. */
export const RichMarkdown: Story = {
  args: { message: buildReply(RICH_REPLY) },
}

/** A reply with highlighted code, which a button copies. */
export const WithCode: Story = {
  args: { message: buildReply(CODE_REPLY) },
}

/** The tools the agent called, folded into one line that opens. */
export const WithSteps: Story = {
  args: {
    message: buildReply(SHORT_REPLY, {
      toolNames: [TOOL_NAMES.lookupKnowledgeBase, TOOL_NAMES.smartSearch, "get_invoice"],
    }),
  },
}

/** The agent thinks: it has no step and no text yet. */
export const Thinking: Story = {
  args: { message: writing({}) },
}

/** The agent works: its steps show as they come, the current one shimmering. */
export const WorkingWithSteps: Story = {
  args: {
    message: writing({ toolNames: [TOOL_NAMES.lookupKnowledgeBase, TOOL_NAMES.smartSearch] }),
  },
}

/** The agent writes: the text streams, and an unfinished block renders as it will end. */
export const Writing: Story = {
  args: {
    message: writing({
      content:
        "Here is how the plans compare:\n\n| Plan | Price |\n| --- | --- |\n| Free | $0 |\n| Pro",
      toolNames: [TOOL_NAMES.lookupKnowledgeBase],
    }),
  },
}

/** The person stopped the reply: what it wrote stays, with a word that it is cut short. */
export const Interrupted: Story = {
  args: {
    message: buildReply("The Pro plan costs $20 a month. It adds", { status: "aborted" }),
  },
}

/** A reply the server still marks as streaming after half an hour: it shows as interrupted. */
export const StaleStreaming: Story = {
  args: {
    message: buildReply("The Pro plan costs $20 a month. It adds", {
      status: "streaming",
      createdAt: storyNow() - STALE_IN_MILLISECONDS,
    }),
  },
}

/** The server failed the reply and said why. */
export const FailedWithServerReason: Story = {
  args: { message: failed({ content: "The model is overloaded. Try again in a minute." }) },
}

/** The file of the person's message could not be uploaded. */
export const FailedUpload: Story = {
  args: { message: failed({ failure: "upload" }) },
}

/** The stream broke off before the reply ended. */
export const FailedEnded: Story = {
  args: { message: failed({ failure: "ended" }) },
}

/** The app could not reach the agent: the app's own text (`texts.agentUnreachable`). */
export const FailedUnreachable: Story = {
  args: { message: failed({ failure: "unreachable" }) },
}

/** The app could not read the reply, as a new version is out (`texts.newVersion`). */
export const FailedContract: Story = {
  args: { message: failed({ failure: "contract" }) },
}

/**
 * A reply this tab streamed, before the server's messages replace it: it can be copied, but takes
 * no feedback yet.
 */
export const LocalReply: Story = {
  args: { message: buildReply(SHORT_REPLY, { id: "local-3f2b0c1e-reply" }) },
}

/** A reply only read, as a reviewer reads a tester's: no feedback, and its tasks do not tick. */
export const ReadOnly: Story = {
  args: { message: buildReply(TASKS_REPLY), isReadOnly: true },
}

/** A reply the server has not dated: no time among its actions. */
export const WithoutTime: Story = {
  args: { message: buildReply(SHORT_REPLY, { createdAt: null }) },
}

/** A task list the person ticks: each tick waits for their next message. */
export const Tasks: Story = {
  args: { message: buildReply(TASKS_REPLY) },
}

/** The ticks a later message of the person sent, which the reply shows. */
export const TasksTickedByALaterMessage: Story = {
  args: { message: buildReply(TASKS_REPLY) },
  parameters: stage({ after: [buildUserMessage(tickingMessage(storyId(100)))] }),
}

/** The tasks of a reply this tab streamed do not tick until it has the server's id. */
export const TasksOfALocalReply: Story = {
  args: { message: buildReply(TASKS_REPLY, { id: "local-3f2b0c1e-reply" }) },
}

/** The documents the reply relied on, in one line that opens on the passages cited. */
export const WithSources: Story = {
  args: { message: buildReply(SHORT_REPLY, { sources: sampleSources }) },
}

/** The project hides the sources (no `sources-tool` feature): the same reply shows none. */
export const SourcesHidden: Story = {
  args: { message: buildReply(SHORT_REPLY, { sources: sampleSources }), hasSourcesTool: false },
}

/** The resources of the agent's libraries the reply points to: a video, a page, an image, a file. */
export const WithResources: Story = {
  args: { message: buildReply(SHORT_REPLY, { resources: sampleResources }) },
}

/** The questions the reply suggests, as buttons: only the last reply has some. */
export const WithFollowUpQuestions: Story = {
  args: { followUpQuestions },
}

/** An MCP App the reply shows, which renders in its sandbox. Its button proposes a message. */
export const WithMcpApp: Story = {
  args: { message: appReply(), appsHtml: { htmls: [releaseNotesAppHtml], isPending: false } },
}

/** The HTML of the app is on its way: a placeholder stands in its place. */
export const McpAppLoading: Story = {
  args: { message: appReply(), appsHtml: { htmls: [], isPending: true } },
}

/** The API sent no HTML for the app, and the reply says nothing: the tool's text shows instead. */
export const McpAppWithoutHtml: Story = {
  args: { message: appReply("."), appsHtml: noAppsHtml },
}

/**
 * The app never initializes: once the host gives up, after a few seconds, the card goes, the
 * tool's text shows in place of the lone "." and a notice says the card could not be displayed.
 * `McpAppsList` and `McpAppNotice` have the stories of a sandbox page that did not load.
 */
export const McpAppFails: Story = {
  args: {
    message: appReply("."),
    appsHtml: { htmls: [{ ...releaseNotesAppHtml, html: BROKEN_APP_HTML }], isPending: false },
  },
}

/** An app with no HTML beside a reply that says something: the reply's own text stays. */
export const McpAppWithoutHtmlAndOwnText: Story = {
  args: { message: appReply("Here are the latest releases."), appsHtml: noAppsHtml },
}

/** What the app adds to the reply, between its resources and its sources (`renderReplyExtras`). */
export const ReplyExtras: Story = {
  args: {
    message: buildReply(SHORT_REPLY, {
      resources: sampleResources.slice(1, 2),
      sources: sampleSources,
    }),
    renderReplyExtras: () => (
      <p className="rounded-lg border bg-muted px-3 py-2 text-sm">
        The app adds this between the resources and the sources.
      </p>
    ),
  },
}

/** What the app adds at the start of the actions, before the copy button (`renderReplyActions`). */
export const ReplyActions: Story = {
  args: {
    renderReplyActions: () => (
      <Button variant="ghost" size="icon-sm" aria-label="Pin the reply">
        <PinIcon aria-hidden />
      </Button>
    ),
  },
}

/** A reply with nothing to copy still shows the app's actions. */
export const ReplyActionsWithoutText: Story = {
  args: {
    message: buildReply("", { status: "aborted" }),
    renderReplyActions: () => (
      <Button variant="ghost" size="icon-sm" aria-label="Bookmark the reply">
        <BookmarkIcon aria-hidden />
      </Button>
    ),
  },
}

/** Everything a reply can hold at once. */
export const Everything: Story = {
  args: {
    message: {
      ...chatMessageOf(appReplyDto(100, RICH_REPLY)),
      toolNames: [TOOL_NAMES.lookupKnowledgeBase, "list_releases"],
      resources: sampleResources.slice(0, 2),
      sources: sampleSources,
    },
    appsHtml: { htmls: [releaseNotesAppHtml], isPending: false },
    followUpQuestions: followUpQuestions.slice(0, 3),
    renderReplyExtras: () => (
      <p className="rounded-lg border bg-muted px-3 py-2 text-sm">What the app adds.</p>
    ),
  },
}
