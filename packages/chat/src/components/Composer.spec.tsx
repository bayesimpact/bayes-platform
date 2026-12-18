import { Toaster } from "@bayes-platform/app-ui/components/sonner"
import { i18n } from "@lingui/core"
import { QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { HttpResponse, http } from "msw"
import { type ReactElement, useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { OutgoingMessage } from "../chat-messages"
import { writeMessage } from "../test/message-box"
import { apiError, mockRoute } from "../test/mock-route"
import { renderWithI18n } from "../test/render-with-i18n"
import { randomConversationParams } from "../test/render-with-query-client"
import { server } from "../test/server"
import { createTestChat, createTestQueryClient, testRoutes } from "../test/test-chat"
import { Composer } from "./Composer"

const SPEECH_LANGUAGES: Record<string, string> = { en: "en-US", fr: "fr-FR" }

/** Where the mocked API uploads a dictation. */
const UPLOAD_URL = "https://uploads.example.org/dictation"

/**
 * Renders a component with a test chat that dictates in the language of the person, a query
 * client and the toasts.
 */
function renderWithSpeech(ui: ReactElement) {
  return renderWithI18n(
    <QueryClientProvider client={createTestQueryClient()}>
      {ui}
      <Toaster />
    </QueryClientProvider>,
    createTestChat({ speechLanguageOf: (locale) => SPEECH_LANGUAGES[locale] ?? locale }),
  )
}

/** A browser's recorder that the test stops: it gives a few bytes of WebM. */
class FakeMediaRecorder extends EventTarget {
  static current: FakeMediaRecorder | null = null
  state: RecordingState = "inactive"
  readonly mimeType = "audio/webm;codecs=opus"

  constructor() {
    super()
    FakeMediaRecorder.current = this
  }

  start() {
    this.state = "recording"
  }

  stop() {
    this.state = "inactive"
    const data = new Blob([new Uint8Array(64)], { type: this.mimeType })
    this.dispatchEvent(Object.assign(new Event("dataavailable"), { data }))
    this.dispatchEvent(new Event("stop"))
  }
}

/** Gives the browser a microphone, or one it refuses. */
function stubMicrophone(isRefused = false) {
  const track = { stop: vi.fn() }
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder)
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: async () => {
        if (isRefused) throw new DOMException("Permission denied", "NotAllowedError")
        return { getTracks: () => [track] }
      },
    },
  })
  return track
}

/** The mocked API of a dictation: what it heard, and the language each transcription asked for. */
function serveDictation(text: string) {
  const languages: (string | undefined)[] = []
  server.use(
    mockRoute(testRoutes.conversation.presignSpeech, () => ({
      speechDocumentId: crypto.randomUUID(),
      uploadUrl: UPLOAD_URL,
    })),
    http.put(UPLOAD_URL, () => new HttpResponse(null, { status: 200 })),
    mockRoute(testRoutes.conversation.transcribeSpeech, ({ payload }) => {
      languages.push(payload.language)
      return { text }
    }),
  )
  return languages
}

function ComposerWithDraft({ onSend }: { onSend: (message: OutgoingMessage) => void }) {
  const [draft, setDraft] = useState("")
  const [agent] = useState(randomConversationParams)
  return (
    <Composer
      agent={agent}
      agentName="Helpful Assistant"
      content={draft}
      onContentChange={setDraft}
      isBusy={false}
      onSend={onSend}
    />
  )
}

beforeEach(() => {
  stubMicrophone()
})

afterEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} })
  vi.unstubAllGlobals()
  FakeMediaRecorder.current = null
})

describe("the dictation", () => {
  it("adds what the person said after what they wrote, once the platform read it", async () => {
    const languages = serveDictation("how are you?")
    const onSend = vi.fn()
    renderWithSpeech(<ComposerWithDraft onSend={onSend} />)
    const messageBox = screen.getByRole("textbox", { name: "Message to Helpful Assistant" })
    await writeMessage(messageBox, "Hello")

    await userEvent.click(await screen.findByRole("button", { name: "Dictate your message" }))
    expect(screen.getByRole("timer")).toHaveTextContent("0:00")
    await userEvent.click(screen.getByRole("button", { name: "Stop the dictation" }))

    await vi.waitFor(() => expect(messageBox.textContent).toBe("Hello how are you?"))
    expect(languages).toEqual([undefined])
    expect(screen.getByRole("button", { name: "Dictate your message" })).toBeEnabled()

    await userEvent.click(screen.getByRole("button", { name: "Send" }))
    expect(onSend).toHaveBeenCalledWith(
      { content: "Hello how are you?", attachment: null },
      expect.any(Function),
    )
  })

  it("lets the platform hear the language, whatever the language of the app", async () => {
    const languages = serveDictation("bonjour")
    i18n.loadAndActivate({ locale: "fr", messages: {} })
    renderWithSpeech(<ComposerWithDraft onSend={vi.fn()} />)

    await userEvent.click(await screen.findByRole("button", { name: "Dictate your message" }))
    await userEvent.click(screen.getByRole("button", { name: "Stop the dictation" }))

    await vi.waitFor(() => expect(languages).toEqual([undefined]))
  })

  it("waits while the platform reads the recording", async () => {
    server.use(
      mockRoute(testRoutes.conversation.presignSpeech, () => ({
        speechDocumentId: crypto.randomUUID(),
        uploadUrl: UPLOAD_URL,
      })),
      http.put(UPLOAD_URL, () => new HttpResponse(null, { status: 200 })),
      // A transcription that never ends.
      mockRoute(testRoutes.conversation.transcribeSpeech, () => new Promise<never>(() => {})),
    )
    renderWithSpeech(<ComposerWithDraft onSend={vi.fn()} />)

    await userEvent.click(await screen.findByRole("button", { name: "Dictate your message" }))
    await userEvent.click(screen.getByRole("button", { name: "Stop the dictation" }))

    expect(await screen.findByRole("button", { name: "Writing what you said" })).toBeDisabled()
  })

  it("says so when the platform cannot read the recording", async () => {
    server.use(mockRoute(testRoutes.conversation.presignSpeech, () => apiError(500)))
    renderWithSpeech(<ComposerWithDraft onSend={vi.fn()} />)

    await userEvent.click(await screen.findByRole("button", { name: "Dictate your message" }))
    await userEvent.click(screen.getByRole("button", { name: "Stop the dictation" }))

    expect(
      await screen.findByText("The dictation could not be read. Try again."),
    ).toBeInTheDocument()
  })

  it("releases the microphone once the recording stops", async () => {
    serveDictation("hello")
    const track = stubMicrophone()
    renderWithSpeech(<ComposerWithDraft onSend={vi.fn()} />)

    await userEvent.click(await screen.findByRole("button", { name: "Dictate your message" }))
    await userEvent.click(screen.getByRole("button", { name: "Stop the dictation" }))

    expect(track.stop).toHaveBeenCalled()
  })

  it("drops the recording when the message leaves first", async () => {
    const languages = serveDictation("late")
    const onSend = vi.fn()
    renderWithSpeech(<ComposerWithDraft onSend={onSend} />)
    const messageBox = screen.getByRole("textbox", { name: "Message to Helpful Assistant" })
    await writeMessage(messageBox, "Hello")

    await userEvent.click(await screen.findByRole("button", { name: "Dictate your message" }))
    await userEvent.click(screen.getByRole("button", { name: "Send" }))

    expect(onSend).toHaveBeenCalled()
    expect(FakeMediaRecorder.current?.state).toBe("inactive")
    expect(languages).toEqual([])
    expect(messageBox.textContent).toBe("")
  })

  it("tells the person in their language when the browser refuses the microphone", async () => {
    stubMicrophone(true)
    i18n.loadAndActivate({
      locale: "fr",
      messages: { "test.microphoneRefused": "L'application n'a pas le droit d'utiliser le micro" },
    })
    renderWithSpeech(<ComposerWithDraft onSend={vi.fn()} />)

    await userEvent.click(await screen.findByRole("button", { name: "Dictate your message" }))

    expect(
      await screen.findByText("L'application n'a pas le droit d'utiliser le micro"),
    ).toBeInTheDocument()
  })

  it("shows the app's text when the browser refuses the microphone", async () => {
    stubMicrophone(true)
    renderWithSpeech(<ComposerWithDraft onSend={vi.fn()} />)

    await userEvent.click(await screen.findByRole("button", { name: "Dictate your message" }))

    expect(await screen.findByText("The app may not use your microphone")).toBeInTheDocument()
  })

  it("is not offered when the platform does not dictate", async () => {
    let isAsked = false
    server.use(
      mockRoute(testRoutes.conversation.getSpeechAvailability, () => {
        isAsked = true
        return { dictation: false, readAloud: true }
      }),
    )
    renderWithSpeech(<ComposerWithDraft onSend={vi.fn()} />)
    await vi.waitFor(() => expect(isAsked).toBe(true))
    expect(screen.queryByRole("button", { name: "Dictate your message" })).not.toBeInTheDocument()
  })

  it("is not offered by a browser that cannot record", () => {
    vi.stubGlobal("MediaRecorder", undefined)
    renderWithSpeech(<ComposerWithDraft onSend={vi.fn()} />)
    expect(screen.queryByRole("button", { name: "Dictate your message" })).not.toBeInTheDocument()
  })
})

describe("the attachment", () => {
  /** Picks a file in the paperclip's picker, which has no name of its own: it is hidden. */
  async function pickFile(file: File) {
    const onSend = vi.fn()
    const { container } = renderWithSpeech(<ComposerWithDraft onSend={onSend} />)
    const picker = container.querySelector<HTMLInputElement>("input[type=file]")
    if (!picker) throw new Error("The composer has no file picker")
    await userEvent.upload(picker, file, { applyAccept: false })
    return onSend
  }

  it("leaves with the message", async () => {
    const file = new File(["%PDF"], "plan.pdf", { type: "application/pdf" })
    const onSend = await pickFile(file)

    await writeMessage(screen.getByRole("textbox"), "Read this", { send: true })

    expect(onSend).toHaveBeenCalledWith(
      { content: "Read this", attachment: { file } },
      expect.any(Function),
    )
  })

  it("refuses a file the contract refuses, and names its limits", async () => {
    const tooLarge = new File(["%PDF"], "plan.pdf", { type: "application/pdf" })
    Object.defineProperty(tooLarge, "size", { value: 11 * 1000 * 1000 })
    await pickFile(tooLarge)
    expect(await screen.findByText("Attach a file of 10 MB at most.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Remove plan.pdf" })).not.toBeInTheDocument()
  })

  it("refuses a file of another type", async () => {
    await pickFile(new File(["text"], "notes.txt", { type: "text/plain" }))
    expect(await screen.findByText("Attach a PDF, PNG or JPEG file.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Remove notes.txt" })).not.toBeInTheDocument()
  })
})

describe("the passages between backticks", () => {
  it("become a chip as soon as their second backtick is typed, and leave as text", async () => {
    const onSend = vi.fn()
    renderWithSpeech(<ComposerWithDraft onSend={onSend} />)
    const messageBox = screen.getByRole("textbox", { name: "Message to Helpful Assistant" })

    // The tests' DOM feeds the editor badly one key at a time: the text before the second
    // backtick is pasted, then that backtick alone is typed, as the key that makes the chip.
    await writeMessage(messageBox, "Fix `max")
    expect(messageBox.querySelector("code")).toBeNull()
    await userEvent.keyboard("`")
    expect(messageBox.querySelector("code")?.textContent).toBe("max")
    await userEvent.paste(" now")
    expect(messageBox.textContent).toBe("Fix max now")

    await userEvent.keyboard("{Enter}")
    expect(onSend).toHaveBeenCalledWith(
      { content: "Fix `max` now", attachment: null },
      expect.any(Function),
    )
  })

  it("keep their chips when pasted, and Shift+Enter starts a new line", async () => {
    const onSend = vi.fn()
    renderWithSpeech(<ComposerWithDraft onSend={onSend} />)
    const messageBox = screen.getByRole("textbox", { name: "Message to Helpful Assistant" })

    await writeMessage(messageBox, "`[Company Name]` Toto Inc.")
    await userEvent.keyboard("{Shift>}{Enter}{/Shift}")
    await userEvent.paste("`Your Title` CEO")
    expect([...messageBox.querySelectorAll("code")].map((chip) => chip.textContent)).toEqual([
      "[Company Name]",
      "Your Title",
    ])

    await userEvent.keyboard("{Enter}")
    expect(onSend).toHaveBeenCalledWith(
      { content: "`[Company Name]` Toto Inc.\n`Your Title` CEO", attachment: null },
      expect.any(Function),
    )
  })
})

describe("the send button", () => {
  const renderComposer = (counts: { annotationCount?: number; taskCount?: number }) =>
    renderWithSpeech(
      <Composer
        agent={randomConversationParams()}
        agentName="Helpful Assistant"
        content=""
        onContentChange={() => {}}
        isBusy={false}
        onSend={() => {}}
        {...counts}
      />,
    )

  it("counts the annotations and the changed tasks that leave with the message, apart", () => {
    renderComposer({ annotationCount: 2, taskCount: 1 })

    const send = screen.getByRole("button", { name: "Send with 2 annotations and 1 changed task" })
    // Annotations in their yellow, tasks in the theme's color.
    expect(within(send).getByText("2")).toHaveClass("bg-annotation")
    expect(within(send).getByText("1")).toHaveClass("bg-primary")
    expect(send).toBeEnabled()
  })

  it("sends changed tasks alone, as annotations alone", () => {
    renderComposer({ taskCount: 2 })

    const send = screen.getByRole("button", { name: "Send with 2 changed tasks" })
    expect(within(send).getByText("2")).toHaveClass("bg-primary")
    expect(send).toBeEnabled()
  })
})

describe("the bar of the message box", () => {
  it("shows what its owner adds to it, just before the button that sends", () => {
    renderWithSpeech(
      <Composer
        agent={randomConversationParams()}
        agentName="Helpful Assistant"
        content=""
        onContentChange={() => undefined}
        isBusy={false}
        toolbar={<button type="button">Version 3</button>}
        onSend={() => undefined}
      />,
    )

    const form = screen
      .getByRole("textbox", { name: "Message to Helpful Assistant" })
      .closest("form")
    if (!form) throw new Error("The message box is a form")
    const buttons = within(form)
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent)
    expect(buttons.slice(-2)).toEqual(["Version 3", "Send"])
    expect(buttons[0]).toBe("Attach a file")
  })

  it("draws the owner's decoration in the box, which knows whether a reply is on its way", () => {
    renderWithSpeech(
      <Composer
        agent={randomConversationParams()}
        agentName="Helpful Assistant"
        content=""
        onContentChange={() => undefined}
        isBusy
        decoration={({ isBusy }) => <output>{isBusy ? "A reply is on its way" : "Idle"}</output>}
        onSend={() => undefined}
      />,
    )

    const box = screen
      .getByRole("textbox", { name: "Message to Helpful Assistant" })
      .closest("form")
    if (!box) throw new Error("The message box is a form")
    expect(within(box).getByRole("status")).toHaveTextContent("A reply is on its way")
  })
})
