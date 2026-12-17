import {
  type McpAppCsp,
  type McpAppMount,
  type McpAppMountError,
  mountMcpApp,
  sandboxScopeOf,
} from "@bayes-platform/mcp-app-host"
import { useLingui } from "@lingui/react/macro"
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react"
import { useChat } from "../chat-context"
import type { ChatMcpApp } from "../chat-messages"

/**
 * Where a card is:
 * - `loading`: the app is on its way, behind a placeholder;
 * - `retrying`: the app is on its way with little hope, since the sandbox page did not load for
 *   an earlier card: the reply shows the tool's text meanwhile, and the card if it comes;
 * - `ready`: the card shows;
 * - `failed`: the app cannot render.
 */
export type McpAppStatus = "loading" | "retrying" | "ready" | "failed"

type UseMcpAppOptions = {
  app: ChatMcpApp
  html: string
  /** The domains the app declares, for its Content Security Policy. */
  csp?: McpAppCsp
  /** The MCP server the app comes from, which names the origin of its sandbox. */
  mcpServerId: string
  /** Puts a text the app proposes in the message box, which the person then sends or not. */
  onMessage: (text: string) => void
  /**
   * Called each time the card changes state: when its app starts (`loading`, or `retrying` with
   * little hope), when it shows (`ready`) and once when the app cannot render (`failed`, with
   * what went wrong).
   */
  onStatusChange: McpAppStatusHandler
}

/** What a card tells of its state, with what went wrong when its app cannot render. */
export type McpAppStatusHandler = (status: McpAppStatus, error?: McpAppMountError) => void

/**
 * Runs an MCP App in the sandbox of a frame, through the host all the platform's apps share
 * (`@bayes-platform/mcp-app-host`): the handshake, the tool's input and result, the app's height,
 * and the links and messages it asks for. The frame talks to the browser outside React, which an
 * effect is for. The card is keyed by its tool call, so the app restarts only for new HTML, new
 * declared domains or another server. The app gets the person's language in its host context, and
 * follows it when they pick another one.
 *
 * It tells the chat whether the sandbox page loaded, which the next cards start from
 * (`McpAppSandboxHealth`).
 */
export function useMcpApp(
  frameRef: RefObject<HTMLIFrameElement | null>,
  { app, html, csp, mcpServerId, onMessage, onStatusChange }: UseMcpAppOptions,
): McpAppStatus {
  const chat = useChat()
  // The apps that share this one's sandbox origin: what one of them found holds for the others.
  const sandboxScope = sandboxScopeOf({ template: chat.mcpAppSandboxOrigin(), key: mcpServerId })
  const [status, setStatus] = useState<McpAppStatus>(() =>
    chat.mcpAppSandbox.isFailing(sandboxScope) ? "retrying" : "loading",
  )
  const { i18n } = useLingui()
  const { locale } = i18n
  // The running app, which a change of language reaches without a restart.
  const mountRef = useRef<McpAppMount | null>(null)
  const readLocale = useEffectEvent(() => locale)
  // Effect events: the messages refetch into new objects, and a new handler or a refetched app
  // must not restart the app.
  const handleMessage = useEffectEvent((text: string) => onMessage(text))
  const handleStatusChange = useEffectEvent((next: McpAppStatus, error?: McpAppMountError) => {
    setStatus(next)
    onStatusChange(next, error)
  })
  const readToolData = useEffectEvent(() => ({ input: app.toolInput, result: app.toolResult }))

  // The app runs in a frame, outside React: an effect mounts it, and takes it down.
  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    // What the sandbox did for the last card lives outside React and changes with no render.
    // It is read here, where the app starts, and the card and the reply both learn the state
    // from this one read: the first paint only guesses it, to show no placeholder by mistake.
    handleStatusChange(chat.mcpAppSandbox.isFailing(sandboxScope) ? "retrying" : "loading")
    const mounted = mountMcpApp(frame, {
      html,
      csp,
      sandbox: { template: chat.mcpAppSandboxOrigin(), key: mcpServerId },
      hostInfo: chat.host,
      locale: readLocale(),
      getToolData: () => readToolData(),
      onMessage: (text) => handleMessage(text),
      onReady: () => {
        chat.mcpAppSandbox.markLoaded(sandboxScope)
        handleStatusChange("ready")
      },
      onFailed: (error) => {
        console.error("An MCP App could not render:", error)
        // An app that fails once its sandbox runs says the origin loads, as a card that shows.
        if (error.step === "sandbox") chat.mcpAppSandbox.markFailed(sandboxScope)
        if (error.step === "app") chat.mcpAppSandbox.markLoaded(sandboxScope)
        handleStatusChange("failed", error)
      },
    })
    mountRef.current = mounted

    return () => {
      if (mountRef.current === mounted) mountRef.current = null
      mounted.unmount()
    }
  }, [
    frameRef,
    html,
    csp,
    mcpServerId,
    sandboxScope,
    chat.host,
    chat.mcpAppSandboxOrigin,
    chat.mcpAppSandbox,
  ])

  // The language lives in React, the app in its frame: an effect tells the app of a new one.
  useEffect(() => {
    mountRef.current?.setLocale(locale)
  }, [locale])

  return status
}
