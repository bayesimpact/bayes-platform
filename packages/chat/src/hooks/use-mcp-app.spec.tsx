import type {
  McpAppFailureStep,
  McpAppMountError,
  McpAppMountOptions,
} from "@bayes-platform/mcp-app-host"
import { i18n } from "@lingui/core"
import { I18nProvider } from "@lingui/react"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ChatProvider } from "../ChatProvider"
import type { ChatMcpApp } from "../chat-messages"
import { createTestChat } from "../test/test-chat"
import { useMcpApp } from "./use-mcp-app"

/** What the app asked the shared host to run, and what it told the running apps since. */
const host = vi.hoisted(
  (): { mounts: McpAppMountOptions[]; locales: string[]; unmounts: number } => ({
    mounts: [],
    locales: [],
    unmounts: 0,
  }),
)

// The shared host runs the app in a frame the tests' DOM does not run: it records what the app
// asks for, and its own specs cover the bridge and the sandbox.
vi.mock("@bayes-platform/mcp-app-host", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@bayes-platform/mcp-app-host")>()),
  mountMcpApp: (_frame: HTMLIFrameElement, options: McpAppMountOptions) => {
    host.mounts.push(options)
    return {
      setLocale: (locale: string) => host.locales.push(locale),
      unmount: () => {
        host.unmounts += 1
      },
    }
  },
}))

const app = (overrides: Partial<ChatMcpApp> = {}): ChatMcpApp => ({
  toolCallId: crypto.randomUUID(),
  mcpServerId: null,
  resourceUri: "ui://plans",
  toolInput: {},
  toolResult: null,
  ...overrides,
})

const chat = createTestChat()

/** What the shared host says of an app that could not render: the real class is mocked away. */
function mountError(step: McpAppFailureStep, sandboxOrigin?: string): McpAppMountError {
  return Object.assign(new Error("The app could not render"), {
    name: "McpAppMountError",
    step,
    sandboxOrigin,
  })
}

/** Gives the language the person picks, with no catalog: the specs read the English source. */
async function activateLocale(locale: string) {
  i18n.loadAndActivate({ locale, messages: {} })
}

function withI18n(appChat: typeof chat) {
  return ({ children }: { children: ReactNode }) => (
    <I18nProvider i18n={i18n}>
      <ChatProvider chat={appChat}>{children}</ChatProvider>
    </I18nProvider>
  )
}

function renderCard(options: Partial<Parameters<typeof useMcpApp>[1]> = {}, appChat = chat) {
  // One ref for the card's life, as `useRef` gives: a new one would restart the app.
  const frameRef = { current: document.createElement("iframe") }
  return renderHook(
    (props: Partial<Parameters<typeof useMcpApp>[1]>) =>
      useMcpApp(frameRef, {
        app: app(),
        html: "<p>Plans</p>",
        mcpServerId: "server-1",
        onMessage: () => {},
        onStatusChange: () => {},
        ...options,
        ...props,
      }),
    { wrapper: withI18n(appChat), initialProps: {} },
  )
}

/** The options of the app the host runs now. */
function lastMount(): McpAppMountOptions {
  const mount = host.mounts.at(-1)
  if (!mount) throw new Error("The host ran no app")
  return mount
}

describe("useMcpApp", () => {
  beforeEach(async () => {
    host.mounts.length = 0
    host.locales.length = 0
    host.unmounts = 0
    await act(() => activateLocale("en"))
  })

  it("runs the app with its HTML as its server wrote it, under the name the app gave its host", () => {
    const html = '<p>Plans</p><iframe src="https://example.org/video"></iframe><p>After</p>'
    renderCard({ html })

    expect(lastMount()).toMatchObject({ html, hostInfo: { name: "test-host" } })
  })

  it("shows the card once the app is ready, and gives up when it fails", async () => {
    const onStatusChange = vi.fn()
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const { result } = renderCard({ onStatusChange })
    expect(result.current).toBe("loading")
    expect(onStatusChange).toHaveBeenLastCalledWith("loading", undefined)

    act(() => lastMount().onReady())
    expect(result.current).toBe("ready")
    expect(onStatusChange).toHaveBeenLastCalledWith("ready", undefined)

    const failure = mountError("app")
    act(() => lastMount().onFailed(failure))
    expect(result.current).toBe("failed")
    expect(onStatusChange).toHaveBeenLastCalledWith("failed", failure)
    expect(onStatusChange).toHaveBeenCalledTimes(3)
    error.mockRestore()
  })

  it("starts the next card with little hope once the sandbox page failed to load", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const appChat = createTestChat()
    renderCard({}, appChat)
    act(() => lastMount().onFailed(mountError("sandbox", "https://usercontent.example")))

    const onStatusChange = vi.fn()
    const { result } = renderCard({ onStatusChange }, appChat)

    expect(result.current).toBe("retrying")
    expect(onStatusChange).toHaveBeenCalledWith("retrying", undefined)
    error.mockRestore()
  })

  it("forgets the failure once a card loads, so the cards after it wait as usual", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const appChat = createTestChat()
    renderCard({}, appChat)
    act(() => lastMount().onFailed(mountError("sandbox", "https://usercontent.example")))
    const retried = renderCard({}, appChat)

    act(() => lastMount().onReady())
    expect(retried.result.current).toBe("ready")

    expect(renderCard({}, appChat).result.current).toBe("loading")
    error.mockRestore()
  })

  it("forgets the failure once the sandbox runs an app, even one that then fails", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const appChat = createTestChat()
    renderCard({}, appChat)
    act(() => lastMount().onFailed(mountError("sandbox", "https://usercontent.example")))
    renderCard({}, appChat)
    act(() => lastMount().onFailed(mountError("app", "https://usercontent.example")))

    expect(renderCard({}, appChat).result.current).toBe("loading")
    error.mockRestore()
  })

  it("keeps the failure to the MCP server whose origin failed, when each server has its own", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const appChat = createTestChat({
      mcpAppSandboxOrigin: () => "https://{label}.usercontent.example",
    })
    renderCard({ mcpServerId: "server-1" }, appChat)
    act(() => lastMount().onFailed(mountError("sandbox", "https://one.usercontent.example")))

    expect(renderCard({ mcpServerId: "server-2" }, appChat).result.current).toBe("loading")
    expect(renderCard({ mcpServerId: "server-1" }, appChat).result.current).toBe("retrying")
    error.mockRestore()
  })

  it("keeps waiting for the next card when the app is what failed, not the sandbox page", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const appChat = createTestChat()
    renderCard({}, appChat)
    act(() => lastMount().onFailed(mountError("app")))

    expect(renderCard({}, appChat).result.current).toBe("loading")
    error.mockRestore()
  })

  it("gives the app the person's language, and the next one they pick", async () => {
    renderCard()
    expect(lastMount().locale).toBe("en")

    await act(() => activateLocale("fr"))

    await waitFor(() => expect(host.locales.at(-1)).toBe("fr"))
    expect(host.mounts).toHaveLength(1)
  })

  it("reads the tool's data and the message handler as they are now, without a restart", () => {
    const first = app({ toolResult: { releases: 1 } })
    const onMessage = vi.fn()
    const { rerender } = renderCard({ app: first })

    rerender({ app: { ...first, toolResult: { releases: 2 } }, onMessage })

    expect(host.mounts).toHaveLength(1)
    expect(lastMount().getToolData()).toEqual({ input: {}, result: { releases: 2 } })
    lastMount().onMessage?.("I picked plan B")
    expect(onMessage).toHaveBeenCalledWith("I picked plan B")
  })

  it("restarts the app for new HTML, and ends it with its card", () => {
    const { rerender, unmount } = renderCard()

    rerender({ html: "<p>New plans</p>" })
    expect(host.unmounts).toBe(1)
    expect(lastMount().html).toBe("<p>New plans</p>")

    unmount()
    expect(host.unmounts).toBe(2)
  })

  it("gives the sandbox the origin template the app's chat holds", () => {
    const template = "https://{label}.usercontent.example"
    renderCard({}, createTestChat({ mcpAppSandboxOrigin: () => template }))

    expect(lastMount().sandbox).toEqual({ template, key: "server-1" })
  })

  it("names the app's MCP server for its sandbox, and restarts the app for another server", () => {
    const { rerender } = renderCard()
    expect(lastMount().sandbox).toMatchObject({ key: "server-1" })

    rerender({ mcpServerId: "server-2" })
    expect(host.unmounts).toBe(1)
    expect(lastMount().sandbox).toMatchObject({ key: "server-2" })
  })
})
