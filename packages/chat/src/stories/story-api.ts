import type {
  ConversationMessageOutputDto,
  McpAppHtmlOutputDto,
} from "@bayes-platform/chat-contracts"
import { delay, getResponse, HttpResponse, http, type RequestHandler } from "msw"
import { mockRoute, mockStreamRoute } from "../test/mock-route"
import { testRoutes } from "../test/test-chat"
import { sampleSpeechUrlOf } from "./sample-speech"
import { messageDto, SHORT_REPLY, storyNow } from "./story-data"

/** What a story sets in its `chat` parameter: the world the mocked API answers from. */
export type ChatStoryParameters = {
  /** The messages of the conversation, oldest first: none by default. */
  messages?: () => ConversationMessageOutputDto[]
  /** The HTML of the MCP Apps the replies show: none by default. */
  appsHtml?: () => McpAppHtmlOutputDto[]
  /**
   * Handlers that win over the world's, such as a failure or an answer that never comes, built on
   * each load so the story starts afresh.
   */
  handlers?: () => RequestHandler[]
}

/** The `parameters` of a story on the mocked API, typed. */
export const chatStory = (parameters: ChatStoryParameters = {}) => ({ chat: parameters })

/** Where the mocked API uploads an attachment. */
const UPLOAD_ORIGIN = "https://uploads.example.org"

/** What the mocked API hears in every dictation. */
export const DICTATED_TEXT = "Which plan suits a team of five?"

/** A small PDF a document or an attachment opens to: a page with one line. */
export const SAMPLE_FILE_URL = "https://example.org/files/pricing-guide.pdf"

/** How long the mocked API takes to read a dictation, so the box shows it waits. */
const TRANSCRIPTION_DELAY_IN_MILLISECONDS = 1000

/** How long the mocked API takes to give the spoken version of a reply. */
const SPEECH_DELAY_IN_MILLISECONDS = 600

/** The handlers of the story on screen. */
let storyHandlers: RequestHandler[] = []
let isFetchMocked = false

/**
 * Answers the chat's requests from the story's handlers, through MSW's `getResponse`, and lets
 * the others reach the network. No Service Worker: the browser of Claude Desktop cannot register
 * one, and every request of the chat goes through `fetch` (as in `apps/desk/src/test/msw/`).
 */
function mockFetch(): void {
  if (isFetchMocked) return
  isFetchMocked = true
  const networkFetch = window.fetch.bind(window)
  const storyFetch: typeof window.fetch = async (input, init) => {
    const request = new Request(input, init)
    const response = await getResponse(storyHandlers, request.clone())
    return response ?? networkFetch(request)
  }
  Object.defineProperty(window, "fetch", { value: storyFetch, configurable: true, writable: true })
}

/** The words of a reply, as the stream sends them, a few at a time. */
function chunksOf(text: string): string[] {
  return text.match(/\S+\s*/g) ?? []
}

/**
 * The handlers of a world: the conversation's messages, which grow with each message the story
 * sends, the HTML of its apps, the feedback, the files, the upload of an attachment, the
 * dictation, which takes a second to read, and the spoken version of a reply.
 */
function worldHandlers(parameters: ChatStoryParameters): RequestHandler[] {
  const messages = parameters.messages?.() ?? []
  const appsHtml = parameters.appsHtml?.() ?? []
  return [
    mockRoute(testRoutes.conversation.getMessages, () => messages),
    mockRoute(testRoutes.conversation.getMcpAppsHtml, () => appsHtml),
    mockRoute(testRoutes.conversation.createMessageFeedback, () => ({ success: true })),
    mockRoute(testRoutes.conversation.getAttachmentUrl, () => ({ url: SAMPLE_FILE_URL })),
    mockRoute(testRoutes.conversation.presignAttachment, () => ({
      attachmentDocumentId: crypto.randomUUID(),
      uploadUrl: `${UPLOAD_ORIGIN}/${crypto.randomUUID()}`,
    })),
    http.put(`${UPLOAD_ORIGIN}/*`, () => new HttpResponse(null, { status: 200 })),
    mockRoute(testRoutes.conversation.getSpeechAvailability, () => ({
      dictation: true,
      readAloud: true,
    })),
    mockRoute(testRoutes.conversation.presignSpeech, () => ({
      speechDocumentId: crypto.randomUUID(),
      uploadUrl: `${UPLOAD_ORIGIN}/${crypto.randomUUID()}`,
    })),
    mockRoute(testRoutes.conversation.transcribeSpeech, async () => {
      await delay(TRANSCRIPTION_DELAY_IN_MILLISECONDS)
      return { text: DICTATED_TEXT }
    }),
    mockRoute(testRoutes.conversation.getReplySpeechUrl, async () => {
      await delay(SPEECH_DELAY_IN_MILLISECONDS)
      return { url: sampleSpeechUrlOf() }
    }),
    mockRoute(testRoutes.documents.getIsPublic, () => ({ isPublicDocument: true })),
    mockRoute(testRoutes.documents.getTemporaryUrl, () => ({ url: SAMPLE_FILE_URL })),
    // The agent answers each message with the same short reply, after a step, word by word.
    mockStreamRoute(testRoutes.conversation.streamReply, ({ payload }) => {
      const userMessageId = crypto.randomUUID()
      const replyId = crypto.randomUUID()
      const now = storyNow()
      messages.push(
        messageDto({
          id: userMessageId,
          role: "user",
          content: payload.content,
          createdAt: now,
          ...(payload.attachmentDocumentId
            ? { attachmentDocumentId: payload.attachmentDocumentId }
            : {}),
        }),
        messageDto({ id: replyId, content: SHORT_REPLY, createdAt: now }),
      )
      return [
        { event: { type: "start", messageId: replyId } },
        { event: { type: "notify_client", toolName: "lookup_knowledge_base" } },
        ...chunksOf(SHORT_REPLY).map((content) => ({
          event: { type: "chunk" as const, messageId: replyId, content },
        })),
        { event: { type: "end", messageId: replyId, fullContent: SHORT_REPLY } },
      ]
    }),
  ]
}

/** Serves a story's world from the mocked API, afresh on each load. */
export function serveStoryWorld(parameters: ChatStoryParameters = {}): void {
  mockFetch()
  storyHandlers = [...(parameters.handlers?.() ?? []), ...worldHandlers(parameters)]
}
