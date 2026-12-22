import type {
  AgentSessionMcpAppHtmlDto,
  AgentSessionMessageDto,
  PublicSessionMessageDto,
} from "@bayes-platform/api-contracts"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  ApiError,
  createSession,
  getMcpAppHtml,
  getSession,
  streamReply,
} from "../api/public-chat-api"
import { hasMcpAppPointer } from "../chat/components/mcp-app-view"
import { failedTurn } from "../chat/failed-turn"
import { embedVariablesKey, parseEmbedVariables } from "../embed-variables"

// ─── Session persistence ───────────────────────────────────────────────────

/** A session the device keeps, with the variables it opened with (`embedVariablesKey`). */
type StoredSession = { sessionId: string; sessionToken: string; variablesKey?: string }

function storageKey(embedToken: string) {
  return `agentstudio:embed:${embedToken}`
}

function loadStoredSession(embedToken: string): StoredSession | null {
  try {
    const raw = localStorage.getItem(storageKey(embedToken))
    return raw ? (JSON.parse(raw) as StoredSession) : null
  } catch {
    return null
  }
}

function saveSession(embedToken: string, session: StoredSession) {
  try {
    localStorage.setItem(storageKey(embedToken), JSON.stringify(session))
  } catch {
    // localStorage unavailable in some cross-origin iframes — silently ignore
  }
}

function clearSession(embedToken: string) {
  try {
    localStorage.removeItem(storageKey(embedToken))
  } catch {}
}

// ─── Message helpers ───────────────────────────────────────────────────────

function toDisplayMessage(msg: {
  id: string
  role: "user" | "assistant" | "tool"
  content: string
  status?: string
  createdAt?: number
  toolCalls?: PublicSessionMessageDto["toolCalls"]
}): PublicSessionMessageDto {
  return {
    id: msg.id,
    role: msg.role,
    content: msg.content,
    status: msg.status as PublicSessionMessageDto["status"],
    createdAt: msg.createdAt ?? Date.now(),
    toolCalls: msg.toolCalls,
  }
}

/**
 * How often a reply found still streaming on load is re-fetched. A reload mid-reply drops the
 * SSE stream but the server keeps writing and settles the message on its own (completed, error,
 * or aborted once found orphaned), so the widget only has to notice.
 */
const STREAMING_RECOVERY_POLL_INTERVAL_MS = 2_000

/**
 * Polls that may fail in a row before the reply is given up on. A single failed read (network
 * blip) says nothing about the reply, which the server is still writing.
 */
const STREAMING_RECOVERY_MAX_CONSECUTIVE_FAILURES = 3

/**
 * Longest a reply is followed before it is shown as interrupted. The server settles an orphaned
 * reply within its own window, so this only guards against that never happening.
 */
const STREAMING_RECOVERY_MAX_WAIT_MS = 30 * 60 * 1000

/** Nobody is looking: skip the poll and catch up on the next visible tick. */
const isTabHidden = () => typeof document !== "undefined" && document.hidden

const hasStreamingReply = (messages: { role: string; status?: string }[]) =>
  messages.some((message) => message.role === "assistant" && message.status === "streaming")

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

// ─── Hook ──────────────────────────────────────────────────────────────────

export type PublicChatStatus = "initializing" | "ready" | "error"

/** i18n key under the "chat" namespace */
export type PublicChatErrorKey =
  | "status.errorAccessDisabled"
  | "status.errorSessionFailed"
  | "status.errorUnknown"

/**
 * Current HTML of the MCP App cards the thread points at. Loaded after the messages, so the
 * transcript shows at once and each card holds a placeholder until its HTML is here.
 */
type McpAppHtmlState = {
  entries: AgentSessionMcpAppHtmlDto[]
  isLoading: boolean
}

const NO_MCP_APP_HTML: McpAppHtmlState = { entries: [], isLoading: false }

export type UsePublicChatResult = {
  status: PublicChatStatus
  messages: AgentSessionMessageDto[]
  /** Current HTML of the MCP App cards in the thread, matched by server and `ui://`. */
  mcpAppHtml: AgentSessionMcpAppHtmlDto[]
  /** The MCP servers have not answered yet: cards without HTML show a placeholder. */
  isMcpAppHtmlLoading: boolean
  isStreaming: boolean
  /** The stored conversation expired and was replaced by a new one: shown until the next message. */
  isPreviousSessionExpired: boolean
  errorKey: PublicChatErrorKey | null
  send: (content: string) => void
  reset: () => void
}

/**
 * @param locale the page's `data-locale` as given ("fr", "fr-CG"…), sent when a session opens so
 * the agent greets in the page's language.
 * @param variablesParam the `variables` of the fragment of the frame's URL, from the page's
 * `data-variables` (`readEmbedVariablesFragment`): a JSON object of the session variables each
 * new session opens with. A stored session opened with other variables is left, and a new one
 * opens.
 */
export function usePublicChat(
  embedToken: string,
  locale?: string,
  variablesParam?: string,
): UsePublicChatResult {
  const [status, setStatus] = useState<PublicChatStatus>("initializing")
  const [messages, setMessages] = useState<AgentSessionMessageDto[]>([])
  const [mcpAppHtml, setMcpAppHtml] = useState<McpAppHtmlState>(NO_MCP_APP_HTML)
  const [isStreaming, setIsStreaming] = useState(false)
  const [errorKey, setErrorKey] = useState<PublicChatErrorKey | null>(null)
  const [isPreviousSessionExpired, setIsPreviousSessionExpired] = useState(false)

  // Keep session in a ref so stream callbacks always see the latest value
  // without re-triggering effects.
  const sessionRef = useRef<StoredSession | null>(null)
  const resetNonceRef = useRef(0)

  /**
   * Loads the card HTML for a thread that was just put on screen. Skipped for threads without
   * cards so no MCP server is contacted for ordinary chats. A failed load keeps the cards
   * already shown; only the placeholders give way to their text.
   */
  const loadMcpAppHtml = useCallback(
    async (session: StoredSession, thread: PublicSessionMessageDto[], nonce: number) => {
      if (!hasMcpAppPointer(thread)) return
      setMcpAppHtml((prev) => ({ ...prev, isLoading: true }))
      try {
        const entries = await getMcpAppHtml(embedToken, session.sessionId, session.sessionToken)
        if (resetNonceRef.current !== nonce) return
        setMcpAppHtml({ entries, isLoading: false })
      } catch {
        if (resetNonceRef.current !== nonce) return
        setMcpAppHtml((prev) => ({ ...prev, isLoading: false }))
      }
    },
    [embedToken],
  )

  const startFreshSession = useCallback(
    async (nonce: number) => {
      clearSession(embedToken)
      sessionRef.current = null
      setMessages([])
      setMcpAppHtml(NO_MCP_APP_HTML)
      setErrorKey(null)
      setIsStreaming(false)
      setStatus("initializing")

      const variables = parseEmbedVariables(variablesParam)
      const newSession = await createSession(embedToken, undefined, variables, locale)
      if (resetNonceRef.current !== nonce) return
      sessionRef.current = newSession
      saveSession(embedToken, { ...newSession, variablesKey: embedVariablesKey(variables) })
      const sessionData = await getSession(
        embedToken,
        newSession.sessionId,
        newSession.sessionToken,
      )
      if (resetNonceRef.current !== nonce) return
      setMessages(sessionData.messages.map(toDisplayMessage))
      setStatus("ready")
    },
    [embedToken, locale, variablesParam],
  )

  const failInit = useCallback((err: unknown, nonce: number) => {
    if (resetNonceRef.current !== nonce) return
    const key: PublicChatErrorKey =
      err instanceof ApiError && err.isUnauthorized
        ? "status.errorAccessDisabled"
        : "status.errorSessionFailed"
    setErrorKey(key)
    setStatus("error")
  }, [])

  // ── Session init ──────────────────────────────────────────────────────────
  useEffect(() => {
    const nonce = resetNonceRef.current
    let cancelled = false

    async function init() {
      const stillCurrent = () => !cancelled && resetNonceRef.current === nonce
      const stored = loadStoredSession(embedToken)
      const variablesKey = embedVariablesKey(parseEmbedVariables(variablesParam))

      if (stored && (stored.variablesKey ?? "") !== variablesKey) {
        // The page now gives other variables (another region, say): their session is a new one.
        clearSession(embedToken)
      } else if (stored) {
        try {
          const sessionData = await getSession(embedToken, stored.sessionId, stored.sessionToken)
          if (!stillCurrent()) return
          sessionRef.current = stored
          setMessages(sessionData.messages.map(toDisplayMessage))
          setStatus("ready")
          void loadMcpAppHtml(stored, sessionData.messages, nonce)
          if (hasStreamingReply(sessionData.messages)) {
            void settleStreamingReply(stored, stillCurrent, nonce)
          }
          return
        } catch (err) {
          if (!stillCurrent()) return
          // 401/403 → session invalid, 410 → session expired: create a new one below
          if (!(err instanceof ApiError && (err.isUnauthorized || err.isSessionExpired))) {
            setErrorKey("status.errorUnknown")
            setStatus("error")
            return
          }
          setIsPreviousSessionExpired(err.isSessionExpired)
          clearSession(embedToken)
        }
      }

      try {
        await startFreshSession(nonce)
      } catch (err) {
        failInit(err, nonce)
      }
    }

    /**
     * Re-fetches the session until its streaming reply settles, keeping the composer locked as
     * it was before the reload. Ends when the reply settles, the session is reset, or the
     * widget unmounts. A session that is no longer accepted is replaced by a fresh one, as on
     * load; other failures are tolerated a few times before the reply is shown as interrupted.
     */
    async function settleStreamingReply(
      session: StoredSession,
      stillCurrent: () => boolean,
      nonce: number,
    ) {
      setIsStreaming(true)
      const giveUpAt = Date.now() + STREAMING_RECOVERY_MAX_WAIT_MS
      let consecutiveFailures = 0
      // The reply can no longer be followed: show it interrupted rather than spinning for good.
      const giveUp = () =>
        setMessages((prev) =>
          prev.map((message) =>
            message.status === "streaming" ? { ...message, status: "aborted" } : message,
          ),
        )
      try {
        while (true) {
          await sleep(STREAMING_RECOVERY_POLL_INTERVAL_MS)
          if (!stillCurrent()) return
          if (isTabHidden()) continue

          try {
            const sessionData = await getSession(
              embedToken,
              session.sessionId,
              session.sessionToken,
            )
            if (!stillCurrent()) return
            consecutiveFailures = 0
            // A snapshot of a reply still being written carries nothing new; only the settled
            // thread replaces what the widget shows.
            if (!hasStreamingReply(sessionData.messages)) {
              setMessages(sessionData.messages.map(toDisplayMessage))
              void loadMcpAppHtml(session, sessionData.messages, nonce)
              return
            }
          } catch (err) {
            if (!stillCurrent()) return
            if (err instanceof ApiError && (err.isUnauthorized || err.isSessionExpired)) {
              setIsPreviousSessionExpired(err.isSessionExpired)
              await startFreshSession(nonce).catch((error) => failInit(error, nonce))
              return
            }
            consecutiveFailures += 1
            if (consecutiveFailures >= STREAMING_RECOVERY_MAX_CONSECUTIVE_FAILURES) return giveUp()
            continue
          }

          // Decided on a fresh answer only: a tab left hidden past the deadline must not declare
          // interrupted a reply the server has since completed.
          if (Date.now() > giveUpAt) return giveUp()
        }
      } finally {
        if (stillCurrent()) setIsStreaming(false)
      }
    }

    void init()
    return () => {
      cancelled = true
    }
  }, [embedToken, failInit, loadMcpAppHtml, startFreshSession, variablesParam])

  const reset = useCallback(() => {
    const nonce = ++resetNonceRef.current
    setIsPreviousSessionExpired(false)
    void startFreshSession(nonce).catch((err) => failInit(err, nonce))
  }, [failInit, startFreshSession])

  // ── Send message ──────────────────────────────────────────────────────────
  const send = useCallback(
    (content: string) => {
      const session = sessionRef.current
      if (!session || isStreaming) return

      const tempUserId = `user-${Date.now()}`
      const tempAssistantId = `assistant-${Date.now()}`
      setIsPreviousSessionExpired(false)

      // Optimistic update: user message + empty streaming placeholder
      setMessages((prev) => {
        const failed = failedTurn(prev)
        if (failed?.user.content === content)
          return [
            ...prev.slice(0, prev.indexOf(failed.reply)),
            { id: tempAssistantId, role: "assistant", content: "", status: "streaming" },
          ]
        return [
          ...prev,
          { id: tempUserId, role: "user", content, status: "completed" },
          { id: tempAssistantId, role: "assistant", content: "", status: "streaming" },
        ]
      })
      setIsStreaming(true)

      void (async () => {
        const nonce = resetNonceRef.current
        try {
          let realMessageId = tempAssistantId
          let shouldHydrate = false

          for await (const event of streamReply(
            embedToken,
            session.sessionId,
            session.sessionToken,
            content,
          )) {
            if (resetNonceRef.current !== nonce) return
            switch (event.type) {
              case "start":
                realMessageId = event.messageId
                setMessages((prev) =>
                  prev.map((message) =>
                    message.id === tempAssistantId ? { ...message, id: realMessageId } : message,
                  ),
                )
                break

              case "chunk":
                setMessages((prev) =>
                  prev.map((message) =>
                    message.id === realMessageId
                      ? { ...message, content: message.content + event.content }
                      : message,
                  ),
                )
                break

              case "end":
                shouldHydrate = true
                // The text is complete but the reply is not: its cards come with the re-read
                // below, seconds later. Keep it streaming until then, so the visitor does not
                // take it for finished and then see cards appear under it.
                setMessages((prev) =>
                  prev.map((message) =>
                    message.id === realMessageId
                      ? { ...message, content: event.fullContent }
                      : message,
                  ),
                )
                break

              case "error":
                setMessages((prev) =>
                  prev.map((message) =>
                    message.id === realMessageId ? { ...message, status: "error" } : message,
                  ),
                )
                return

              case "notify_client":
                // Tool call in progress — no UI change needed in the embed
                break
            }
          }

          if (!shouldHydrate) throw new Error("The reply stream ended before the answer")
          // The stream carries no tool calls: re-read the thread so the reply gets the cards it
          // ran, then load their HTML. Both happen only after the SSE generator's `finally` has
          // closed the stream's MCP session: fetching on `end` raced that close and
          // `resources/read` often failed, so the card appeared only on reload.
          if (resetNonceRef.current !== nonce) return
          try {
            const sessionData = await getSession(
              embedToken,
              session.sessionId,
              session.sessionToken,
            )
            if (resetNonceRef.current !== nonce) return
            setMessages(sessionData.messages.map(toDisplayMessage))
            void loadMcpAppHtml(session, sessionData.messages, nonce)
          } catch {
            // Keep the streamed text, settled, if the re-read fails.
            setMessages((prev) =>
              prev.map((message) =>
                message.id === realMessageId && message.status === "streaming"
                  ? { ...message, status: "completed" }
                  : message,
              ),
            )
          }
        } catch (err) {
          if (resetNonceRef.current !== nonce) return
          // Expired while the widget was open: every retry would fail, so start a new session.
          if (err instanceof ApiError && err.isSessionExpired) {
            const freshNonce = ++resetNonceRef.current
            setIsPreviousSessionExpired(true)
            void startFreshSession(freshNonce).catch((error) => failInit(error, freshNonce))
            return
          }
          setMessages((prev) =>
            prev.map((message) =>
              message.id === tempAssistantId || message.status === "streaming"
                ? { ...message, status: "error" }
                : message,
            ),
          )
        } finally {
          if (resetNonceRef.current === nonce) {
            setIsStreaming(false)
          }
        }
      })()
    },
    [embedToken, failInit, isStreaming, loadMcpAppHtml, startFreshSession],
  )

  return {
    status,
    messages,
    mcpAppHtml: mcpAppHtml.entries,
    isMcpAppHtmlLoading: mcpAppHtml.isLoading,
    isStreaming,
    isPreviousSessionExpired,
    errorKey,
    send,
    reset,
  }
}
