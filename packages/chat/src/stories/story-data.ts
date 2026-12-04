import {
  type ConversationFormOutputDto,
  type ConversationMessageOutputDto,
  type ConversationParamsDto,
  conversationFormOutputSchema,
  conversationMessageOutputSchema,
  type McpAppHtmlOutputDto,
  TOOL_NAMES,
} from "@bayes-platform/chat-contracts"
import { annotationLine } from "../annotation"
import { type ChatMessage, toChatMessages } from "../chat-messages"
import { taskCheckLine } from "../task-checks"

// The sample data of the stories: one conversation with a neutral agent, the same ids on every
// load, and builders for each kind of message the chat shows.

/** The name of the agent of every story. */
export const AGENT_NAME = "Helpful Assistant"

/** The conversation every story shows. */
export const storyConversation: ConversationParamsDto = {
  organizationId: "0b8e3c4a-1d2f-4e5a-8b6c-7d8e9f0a1b2c",
  projectId: "1c9f4d5b-2e3a-4f6b-9c7d-8e9f0a1b2c3d",
  agentId: "2da05e6c-3f4b-4a7c-8d8e-9f0a1b2c3d4e",
  agentSessionId: "3eb16f7d-4a5c-4b8d-9e9f-0a1b2c3d4e5f",
}

/** One minute, in milliseconds. */
const MINUTE = 60_000

/**
 * The moment of the stories: now, so the times read "a few minutes ago". The stories never wait
 * long enough for a reply marked as streaming to time out.
 */
export const storyNow = () => Date.now()

/** A fixed uuid from a number, so a story's ids stay the same from one load to the next. */
export function storyId(number: number): string {
  return `00000000-0000-4000-8000-${number.toString(16).padStart(12, "0")}`
}

/** A message of the API, checked by its schema, from what a story sets. */
export function messageDto(
  overrides: Partial<ConversationMessageOutputDto> & Pick<ConversationMessageOutputDto, "id">,
): ConversationMessageOutputDto {
  return conversationMessageOutputSchema.parse({
    role: "assistant",
    content: "",
    status: "completed",
    createdAt: storyNow() - 5 * MINUTE,
    ...overrides,
  })
}

/** A message of the person. */
export function userDto(
  number: number,
  content: string,
  overrides: Partial<ConversationMessageOutputDto> = {},
): ConversationMessageOutputDto {
  return messageDto({ id: storyId(number), role: "user", content, ...overrides })
}

/** A reply of the agent. */
export function replyDto(
  number: number,
  content: string,
  overrides: Partial<ConversationMessageOutputDto> = {},
): ConversationMessageOutputDto {
  return messageDto({ id: storyId(number), role: "assistant", content, ...overrides })
}

/** A call of a tool, as a persisted reply keeps it. */
export function toolCall(
  name: string,
  toolArguments: Record<string, unknown> = {},
  extra: Partial<NonNullable<ConversationMessageOutputDto["toolCalls"]>[number]> = {},
) {
  return { id: `call-${name}-${crypto.randomUUID()}`, name, arguments: toolArguments, ...extra }
}

/** One message as the chat shows it, from a message of the API. */
export function chatMessageOf(dto: ConversationMessageOutputDto): ChatMessage {
  const [message] = toChatMessages([dto])
  if (!message) throw new Error("A tool message shows nothing: give a user or an assistant message")
  return message
}

/** A reply as the chat shows it, with what a story sets over a completed one. */
export function buildReply(content: string, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return { ...chatMessageOf(replyDto(100, content)), ...overrides }
}

/** A message of the person as the chat shows it. */
export function buildUserMessage(
  content: string,
  overrides: Partial<ChatMessage> = {},
): ChatMessage {
  return { ...chatMessageOf(userDto(99, content)), ...overrides }
}

// The texts of the replies.

export const SHORT_REPLY =
  "The Pro plan costs $20 a month. It adds priority support and lets five people share one account."

export const RICH_REPLY = `## Plans at a glance

Each plan renews **every month**, and you can change it at any time. The Pro plan also adds priority support.

| Plan | Price | Seats | Support |
| --- | --- | --- | --- |
| Free | $0 | 1 | Community |
| Pro | $20 | 5 | Priority |
| Team | $50 | 20 | Dedicated |

### What changes when you upgrade

1. Your seats go up at once.
2. You pay the difference for the rest of the month.
3. The next invoice shows the new plan.

- Invoices are in the \`Billing\` tab.
- A plan can be paused for up to *three months*.

> Tip: a yearly plan costs two months less.

Read more in the [pricing page](https://example.org/pricing).

\`\`\`json
{
  "plan": "pro",
  "seats": 5,
  "renews": "monthly"
}
\`\`\`
`

export const TASKS_REPLY = `Here is what to do to move to the Pro plan:

- [ ] Open the Billing tab
- [ ] Pick the Pro plan
- [x] Check your payment method
- [ ] Invite your team`

export const CODE_REPLY = `Call the API with your key:

\`\`\`typescript
const response = await fetch("https://api.example.org/v1/plans", {
  headers: { Authorization: \`Bearer \${apiKey}\` },
})
const plans = await response.json()
console.log(plans.map((plan) => plan.name))
\`\`\`

Then read the \`plans\` field of the answer.`

/** A long code block, which folds to its start. */
export const LONG_CODE = Array.from(
  { length: 60 },
  (_, line) => `export const plan${line + 1} = { name: "Plan ${line + 1}", seats: ${line + 1} }`,
).join("\n")

export const LONG_USER_MESSAGE = Array.from(
  { length: 12 },
  (_, line) =>
    `Line ${line + 1}: I would like to know how the plans compare when a team grows over the year.`,
).join("\n")

/** A message that quotes passages of a reply, with a note on each. */
export function quotingMessage(replyId: string): string {
  return [
    annotationLine("Pro plan", "Is it the same price for a team?", {
      replyId,
      occurrence: 1,
    }),
    annotationLine("priority support", "How fast is it?", { replyId, occurrence: 1 }),
    "And can I try it first?",
  ].join("\n")
}

/** A message that ticks tasks of a reply, and says a word besides. */
export function tickingMessage(replyId: string): string {
  return [
    taskCheckLine({ replyId, item: 1, isChecked: true, text: "Open the Billing tab" }),
    taskCheckLine({ replyId, item: 2, isChecked: true, text: "Pick the Pro plan" }),
    taskCheckLine({ replyId, item: 3, isChecked: false, text: "Check your payment method" }),
    "Done with the first two.",
  ].join("\n")
}

// What comes with a reply.

export const followUpQuestions = [
  "What does renew mean?",
  "How do I cancel my plan?",
  "Can I change my plan later?",
  "Do I get a refund if I cancel in the middle of the month, and how long does it take to reach my account?",
]

export const sampleSources = [
  {
    documentId: storyId(501),
    documentTitle: "Pricing guide.pdf",
    chunks: [
      {
        chunkId: "chunk-1",
        partialContent: "The Pro plan costs $20 a month for up to five seats.",
      },
      { chunkId: "chunk-2", partialContent: "Priority support answers within four hours." },
    ],
  },
  {
    documentId: storyId(502),
    documentTitle: "Support terms.docx",
    chunks: [{ chunkId: "chunk-3", partialContent: "Plans renew each month on the same day." }],
  },
  {
    documentId: storyId(503),
    documentTitle: "https://example.org/help/billing",
    documentSourceType: "webCrawl",
    chunks: [{ chunkId: "chunk-4", partialContent: "Invoices are sent by email." }],
  },
]

export const sampleResources = [
  {
    id: "resource-video",
    title: "How to change your plan",
    description: "A two-minute video that walks through the Billing tab.",
    link: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
  },
  {
    id: "resource-page",
    title: "Pricing page",
    description: "Every plan and what it includes.",
    link: "https://example.org/pricing",
  },
  {
    id: "resource-image",
    title: "Plan comparison chart",
    description: "The plans side by side.",
    link: "https://placehold.co/800x450.png",
  },
  {
    id: "resource-file",
    title: "Billing handbook",
    description: "A file of the agent's library, which shows as an image when it is one.",
    link: `/organizations/${storyConversation.organizationId}/projects/${storyConversation.projectId}/resource-libraries/${storyId(601)}/resources/${storyId(602)}/file`,
  },
  {
    id: "resource-no-link",
    title: "Office opening hours",
    description: "A resource whose link is neither a web page nor a library file: no link.",
    link: "mailto:support@example.org",
  },
]

// The MCP Apps.

export const MCP_SERVER_ID = "release-notes-server"
export const MCP_RESOURCE_URI = "ui://release-notes/card"

/**
 * A small MCP App, written against the protocol itself: it initializes, shows the tool's result,
 * reports its height, and proposes a message for the person to send.
 */
export const RELEASE_NOTES_APP_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
body{margin:0;font:14px system-ui,sans-serif;color:#1a1a1a}
.card{padding:12px 14px;display:flex;flex-direction:column;gap:8px}
h2{margin:0;font-size:14px}
ul{margin:0;padding-left:18px}
button{align-self:flex-start;border:1px solid #ddd;background:#fff;border-radius:8px;padding:6px 10px;cursor:pointer}
</style></head><body>
<div class="card"><h2>Release notes</h2><ul id="list"><li>Loading…</li></ul>
<button id="ask">Ask about the latest release</button></div>
<script>
var nextId = 1;
function send(message) { window.parent.postMessage(Object.assign({ jsonrpc: "2.0" }, message), "*"); }
function request(method, params) { send({ id: nextId++, method: method, params: params }); }
function reportHeight() {
  send({ method: "ui/notifications/size-changed", params: { height: document.documentElement.scrollHeight } });
}
window.addEventListener("message", function (event) {
  var message = event.data;
  if (!message || message.jsonrpc !== "2.0") return;
  if (message.id === 1 && message.result) {
    send({ method: "ui/notifications/initialized", params: {} });
    reportHeight();
  }
  if (message.method === "ui/notifications/tool-result") {
    var releases = (message.params.structuredContent || {}).releases || [];
    document.getElementById("list").innerHTML = releases
      .map(function (release) { return "<li>" + release + "</li>"; })
      .join("");
    reportHeight();
  }
  if (message.id !== undefined && message.method) send({ id: message.id, result: {} });
});
document.getElementById("ask").addEventListener("click", function () {
  request("ui/message", { role: "user", content: [{ type: "text", text: "What changed in 2.3?" }] });
});
request("ui/initialize", {
  appInfo: { name: "release-notes", version: "1.0.0" },
  appCapabilities: {},
  protocolVersion: "2026-01-26",
});
</script></body></html>`

/** An app whose HTML never initializes, which the host gives up on. */
export const BROKEN_APP_HTML = "<!doctype html><html><body><p>Not an app</p></body></html>"

/** The HTML of the release notes app, as the API sends it. */
export const releaseNotesAppHtml: McpAppHtmlOutputDto = {
  mcpServerId: MCP_SERVER_ID,
  resourceUri: MCP_RESOURCE_URI,
  html: RELEASE_NOTES_APP_HTML,
}

/** The call of the tool that shows the release notes app, with its result. */
export function releaseNotesToolCall(text = "Version 2.3 adds yearly plans.") {
  return toolCall(
    "list_releases",
    { product: "billing" },
    {
      mcpApp: { mcpServerId: MCP_SERVER_ID, resourceUri: MCP_RESOURCE_URI },
      result: {
        content: [{ type: "text", text }],
        structuredContent: { releases: ["2.3: yearly plans", "2.2: team seats", "2.1: invoices"] },
      },
    },
  )
}

/** A reply that shows the release notes app. */
export function appReplyDto(number: number, content = "Here are the latest releases.") {
  return replyDto(number, content, {
    toolCalls: [releaseNotesToolCall()],
  })
}

// The forms.

/** A form an agent fills in, checked by its schema. */
export function buildForm(overrides: Partial<ConversationFormOutputDto> = {}) {
  return conversationFormOutputSchema.parse({
    agentId: storyConversation.agentId,
    agentName: AGENT_NAME,
    status: "in_progress",
    state: {
      fullName: "Alex Martin",
      email: "alex@example.org",
      plan: "Pro",
      seats: 5,
      wantsInvoice: true,
    },
    outputJsonSchema: {
      properties: {
        fullName: { type: "string", description: "The name of the person" },
        email: { type: "string" },
        plan: { type: "string" },
        seats: { type: "number" },
        wantsInvoice: { type: "boolean" },
        notes: { type: "string" },
      },
      propertyOrdering: ["fullName", "email", "plan", "seats", "wantsInvoice", "notes"],
    },
    updatedAt: storyNow() - 2 * MINUTE,
    ...overrides,
  })
}

// Whole conversations.

/** A conversation of two exchanges, the second one with sources, resources and questions. */
export function sampleConversation(): ConversationMessageOutputDto[] {
  return [
    userDto(1, "Which plan should I pick for a team of five?", {
      createdAt: storyNow() - 30 * MINUTE,
    }),
    replyDto(2, RICH_REPLY, {
      createdAt: storyNow() - 29 * MINUTE,
      toolCalls: [toolCall(TOOL_NAMES.lookupKnowledgeBase, { query: "plans" })],
    }),
    userDto(3, "How do I change my plan?", { createdAt: storyNow() - 10 * MINUTE }),
    replyDto(4, TASKS_REPLY, {
      createdAt: storyNow() - 9 * MINUTE,
      toolCalls: [
        toolCall(TOOL_NAMES.lookupKnowledgeBase, { query: "change plan" }),
        toolCall(TOOL_NAMES.sources, { sources: sampleSources }),
        toolCall(TOOL_NAMES.surfaceResources, { resources: sampleResources.slice(0, 2) }),
        toolCall(TOOL_NAMES.suggestFollowUpQuestions, { questions: followUpQuestions.slice(0, 3) }),
      ],
    }),
  ]
}
