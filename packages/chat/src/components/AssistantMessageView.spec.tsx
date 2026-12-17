import type {
  McpAppFailureStep,
  McpAppMountError,
  McpAppMountOptions,
  McpAppSandboxProbe,
} from "@bayes-platform/mcp-app-host"
import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { HttpResponse } from "msw"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ChatMessage } from "../chat-messages"
import { mockRoute } from "../test/mock-route"
import { renderWithQueryClient } from "../test/render-with-query-client"
import { server } from "../test/server"
import { createTestChat, testRoutes } from "../test/test-chat"
import { AssistantMessageView } from "./AssistantMessageView"

/** What the cards asked the shared host to run, and what the sandbox origin answers a probe. */
const host = vi.hoisted(
  (): { mounts: McpAppMountOptions[]; probe: McpAppSandboxProbe; probed: string[] } => ({
    mounts: [],
    probe: "other_answer",
    probed: [],
  }),
)

// The shared host runs an app in a frame the tests' DOM does not run, and its probe asks the
// network: both are recorded here, and their own specs cover them.
vi.mock("@bayes-platform/mcp-app-host", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@bayes-platform/mcp-app-host")>()),
  mountMcpApp: (_frame: HTMLIFrameElement, options: McpAppMountOptions) => {
    host.mounts.push(options)
    return { setLocale: () => {}, unmount: () => {} }
  },
  probeMcpAppSandbox: async (sandboxOrigin: string) => {
    host.probed.push(sandboxOrigin)
    return host.probe
  },
}))

const SANDBOX_ORIGIN = "https://3f2a9c.usercontent.example"
const RESOURCE_URI = "ui://plans"
const NOTICE = "The interactive card could not be displayed."
const TOOL_TEXT = "Three plans are available."

/** What the shared host says of an app that could not render: the real class is mocked away. */
function mountError(step: McpAppFailureStep, sandboxOrigin?: string): McpAppMountError {
  return Object.assign(new Error("The app could not render"), {
    name: "McpAppMountError",
    step,
    sandboxOrigin,
  })
}

/** A reply of the agent, as the conversation holds it. */
function reply(overrides: Partial<ChatMessage>): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: "assistant",
    content: "The Pro plan covers several teams.",
    status: "completed",
    toolNames: [],
    toolResults: [],
    createdAt: null,
    failure: null,
    sources: [],
    resources: [],
    attachment: null,
    mcpApps: [],
    followUpQuestions: [],
    ...overrides,
  }
}

/** A reply that says nothing of its own and shows one app, whose tool answered with a text. */
function appReply(toolCallId = "call-1"): ChatMessage {
  return reply({
    content: ".",
    mcpApps: [
      {
        toolCallId,
        mcpServerId: "server-1",
        resourceUri: RESOURCE_URI,
        toolInput: {},
        toolResult: { content: [{ type: "text", text: TOOL_TEXT }] },
      },
    ],
  })
}

const appsHtml = {
  htmls: [{ mcpServerId: "server-1", resourceUri: RESOURCE_URI, html: "<p>Plans</p>" }],
  isPending: false,
}

/** Renders a reply, only read unless the spec says otherwise, so it sends no feedback. */
function renderReply(
  message: ChatMessage,
  {
    renderReplyActions,
    isReadOnly = true,
    chat = createTestChat(),
  }: {
    renderReplyActions?: (message: ChatMessage) => React.ReactNode
    isReadOnly?: boolean
    chat?: ReturnType<typeof createTestChat>
  } = {},
) {
  return renderWithQueryClient(
    <AssistantMessageView
      conversation={{
        organizationId: crypto.randomUUID(),
        projectId: crypto.randomUUID(),
        agentId: crypto.randomUUID(),
        agentSessionId: crypto.randomUUID(),
      }}
      message={message}
      now={Date.now()}
      hasSourcesTool={false}
      appsHtml={message.mcpApps.length > 0 ? appsHtml : { htmls: [], isPending: false }}
      onAppMessage={() => {}}
      onOpenResource={() => {}}
      taskChecks={{ pending: [], clear: () => {}, statesOf: () => new Map(), toggle: () => {} }}
      followUpQuestions={[]}
      onFollowUpQuestion={() => {}}
      renderReplyActions={renderReplyActions}
      isReadOnly={isReadOnly}
    />,
    chat,
  )
}

/** The options of the app the host runs now. */
function lastMount(): McpAppMountOptions {
  const mount = host.mounts.at(-1)
  if (!mount) throw new Error("The host ran no app")
  return mount
}

/** Records the reports the API gets. */
function recordReports(): unknown[] {
  const reports: unknown[] = []
  server.use(
    mockRoute(testRoutes.conversation.reportMcpAppFailure, ({ payload }) => {
      reports.push(payload)
      return { success: true }
    }),
  )
  return reports
}

describe("the actions under a reply", () => {
  it("open with what the app adds, just before the copy button", () => {
    renderReply(reply({}), {
      renderReplyActions: () => <button type="button">Version 2</button>,
    })

    const added = screen.getByRole("button", { name: "Version 2" })
    const copy = screen.getByRole("button", { name: "Copy the reply" })
    expect(added.parentElement).toBe(copy.parentElement)
    expect(added.compareDocumentPosition(copy)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it("show what the app adds under a reply with nothing to copy", () => {
    renderReply(reply({ status: "error", content: "", failure: "ended" }), {
      renderReplyActions: () => <button type="button">Version 2</button>,
    })

    expect(screen.getByRole("button", { name: "Version 2" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Copy the reply" })).not.toBeInTheDocument()
  })

  it("stay out of a reply the app adds nothing to and that has nothing to copy", () => {
    const { container } = renderReply(reply({ status: "error", content: "", failure: "ended" }), {
      renderReplyActions: () => null,
    })

    expect(container.querySelector('[data-slot="message-footer"]')).toBeNull()
  })
})

describe("a reply whose MCP App cannot render", () => {
  beforeEach(() => {
    host.mounts.length = 0
    host.probed.length = 0
    host.probe = "other_answer"
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  it("shows the tool's text and a notice that opens on the sandbox address", async () => {
    recordReports()
    renderReply(appReply(), { isReadOnly: false })
    expect(screen.queryByText(TOOL_TEXT)).not.toBeInTheDocument()

    act(() => lastMount().onFailed(mountError("sandbox", SANDBOX_ORIGIN)))

    expect(screen.getByText(TOOL_TEXT)).toBeInTheDocument()
    await userEvent.click(screen.getByText(NOTICE))
    expect(await screen.findByText("3f2a9c.usercontent.example")).toBeVisible()
  })

  it("shows the notice alone when the tool's text is JSON", () => {
    recordReports()
    const toolData = JSON.stringify({ title: "Plans", items: [{ name: "Starter" }] })
    const message = appReply()
    renderReply(
      {
        ...message,
        mcpApps: message.mcpApps.map((app) => ({
          ...app,
          toolResult: { content: [{ type: "text", text: toolData }] },
        })),
      },
      { isReadOnly: false },
    )

    act(() => lastMount().onFailed(mountError("sandbox", SANDBOX_ORIGIN)))

    expect(screen.getByText(NOTICE)).toBeInTheDocument()
    expect(screen.queryByText(/Starter/)).not.toBeInTheDocument()
  })

  it("tells the API what the browser saw, with what answers at the sandbox origin", async () => {
    const reports = recordReports()
    renderReply(appReply(), { isReadOnly: false })

    act(() => lastMount().onFailed(mountError("sandbox", SANDBOX_ORIGIN)))

    await waitFor(() => expect(reports).toHaveLength(1))
    expect(reports[0]).toEqual({
      toolCallId: "call-1",
      step: "sandbox",
      probe: "other_answer",
      isOnline: true,
      sandboxOrigin: SANDBOX_ORIGIN,
    })
    expect(host.probed).toEqual([SANDBOX_ORIGIN])
  })

  it("says the browser was offline when the card failed, whatever it is once the report leaves", async () => {
    const reports = recordReports()
    renderReply(appReply(), { isReadOnly: false })
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)

    act(() => lastMount().onFailed(mountError("sandbox", SANDBOX_ORIGIN)))
    onLine.mockReturnValue(true)

    await waitFor(() => expect(reports).toHaveLength(1))
    expect(reports[0]).toMatchObject({ step: "sandbox", isOnline: false })
    onLine.mockRestore()
  })

  it("asks no origin when the app itself failed, and names no address", async () => {
    const reports = recordReports()
    renderReply(appReply(), { isReadOnly: false })

    act(() => lastMount().onFailed(mountError("app", SANDBOX_ORIGIN)))

    await waitFor(() => expect(reports).toHaveLength(1))
    expect(reports[0]).toEqual({
      toolCallId: "call-1",
      step: "app",
      isOnline: true,
      sandboxOrigin: SANDBOX_ORIGIN,
    })
    expect(host.probed).toEqual([])
    expect(screen.getByText(NOTICE).closest("button")).toBeNull()
  })

  it("reports once the sandbox page that fails for every card", async () => {
    const reports = recordReports()
    const chat = createTestChat()
    renderReply(appReply("call-1"), { isReadOnly: false, chat })
    act(() => lastMount().onFailed(mountError("sandbox", SANDBOX_ORIGIN)))
    await waitFor(() => expect(reports).toHaveLength(1))

    renderReply(appReply("call-2"), { isReadOnly: false, chat })
    act(() => lastMount().onFailed(mountError("sandbox", SANDBOX_ORIGIN)))

    await waitFor(() => expect(screen.getAllByText(TOOL_TEXT)).toHaveLength(2))
    expect(reports).toHaveLength(1)
  })

  it("reports once the setting of the install that fails every card", async () => {
    const reports = recordReports()
    const chat = createTestChat()
    renderReply(appReply("call-1"), { isReadOnly: false, chat })
    act(() => lastMount().onFailed(mountError("configuration")))
    await waitFor(() => expect(reports).toHaveLength(1))

    renderReply(appReply("call-2"), { isReadOnly: false, chat })
    act(() => lastMount().onFailed(mountError("configuration")))

    await waitFor(() => expect(screen.getAllByText(TOOL_TEXT)).toHaveLength(2))
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({ toolCallId: "call-1", step: "configuration" })
  })

  it("sends with the next card the report that could not leave", async () => {
    const chat = createTestChat()
    let answers = 0
    const reports: unknown[] = []
    server.use(
      mockRoute(testRoutes.conversation.reportMcpAppFailure, ({ payload }) => {
        answers += 1
        if (answers === 1) return HttpResponse.json({ message: "Unavailable" }, { status: 503 })
        reports.push(payload)
        return { success: true }
      }),
    )
    renderReply(appReply("call-1"), { isReadOnly: false, chat })
    act(() => lastMount().onFailed(mountError("sandbox", SANDBOX_ORIGIN)))
    await waitFor(() => expect(answers).toBe(1))

    renderReply(appReply("call-2"), { isReadOnly: false, chat })
    act(() => lastMount().onFailed(mountError("sandbox", SANDBOX_ORIGIN)))

    await waitFor(() => expect(reports).toHaveLength(1))
    expect(reports[0]).toMatchObject({ toolCallId: "call-2", step: "sandbox" })
  })

  it("reports nothing from a reply that is only read", async () => {
    const reports = recordReports()
    renderReply(appReply())

    act(() => lastMount().onFailed(mountError("sandbox", SANDBOX_ORIGIN)))

    expect(await screen.findByText(NOTICE)).toBeInTheDocument()
    expect(reports).toEqual([])
    expect(host.probed).toEqual([])
  })

  it("shows the tool's text at once after a first failure, and the card if it comes after all", async () => {
    recordReports()
    const chat = createTestChat()
    renderReply(appReply("call-1"), { isReadOnly: false, chat })
    act(() => lastMount().onFailed(mountError("sandbox", SANDBOX_ORIGIN)))

    const { container } = renderReply(appReply("call-2"), { isReadOnly: false, chat })

    // No wait: the text and the notice are there before the host gives up on this card.
    expect(screen.getAllByText(TOOL_TEXT)).toHaveLength(2)
    expect(screen.getAllByText(NOTICE)).toHaveLength(2)
    expect(container.querySelector('[aria-busy="true"]')).toBeNull()

    act(() => lastMount().onReady())

    expect(screen.getAllByText(TOOL_TEXT)).toHaveLength(1)
    expect(screen.getAllByText(NOTICE)).toHaveLength(1)
    expect(container.querySelector("iframe")).toBeVisible()
  })
})
