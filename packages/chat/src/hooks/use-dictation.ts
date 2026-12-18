import type { AgentParamsDto } from "@bayes-platform/chat-contracts"
import { useLingui } from "@lingui/react/macro"
import { useRef } from "react"
import { toast } from "sonner"
import { useTranscribeSpeech } from "../api/mutations"
import { useChat } from "../chat-context"
import { useAudioRecorder } from "./use-audio-recorder"

/** Where the dictation is: off, hearing the person, or turning what they said into text. */
export type DictationStatus = "idle" | "recording" | "transcribing"

type UseDictationOptions = {
  /** The agent the message goes to: the platform transcribes the dictation for it. */
  agent: AgentParamsDto
  content: string
  onContentChange: (content: string) => void
}

/**
 * Dictation into the message box, in the app's language: the browser records the person, the
 * platform turns the recording into text, and the text joins what they wrote before they
 * started. The audio never leaves for the browser's vendor.
 */
export function useDictation({ agent, content, onContentChange }: UseDictationOptions) {
  const { t, i18n } = useLingui()
  const chat = useChat()
  const transcription = useTranscribeSpeech(agent)
  // What the box held when the dictation started, which the spoken words follow.
  const prefixRef = useRef("")
  // Lets a sent message drop a transcription still on its way.
  const abortRef = useRef<AbortController | null>(null)

  const recorder = useAudioRecorder({
    onRecorded: (recording) => {
      const controller = new AbortController()
      abortRef.current = controller
      transcription.mutate(
        { recording, language: chat.speechLanguageOf(i18n.locale), signal: controller.signal },
        {
          onSuccess: (text) => {
            if (controller.signal.aborted || text.trim() === "") return
            onContentChange(`${prefixRef.current}${text.trim()}`)
          },
          onError: () => {
            if (!controller.signal.aborted)
              toast.error(t`The dictation could not be read. Try again.`)
          },
        },
      )
    },
    onFailure: (failure) =>
      toast.error(
        failure === "notAllowed"
          ? t(chat.texts.microphoneRefused)
          : t`The microphone could not start. Try again.`,
      ),
  })

  const status: DictationStatus = recorder.isRecording
    ? "recording"
    : transcription.isPending
      ? "transcribing"
      : "idle"

  const start = () => {
    const written = content.trimEnd()
    prefixRef.current = written === "" ? "" : `${written} `
    void recorder.start()
  }

  /** Drops the dictation: the recording and the transcription on its way. */
  const stop = () => {
    recorder.cancel()
    abortRef.current?.abort()
    abortRef.current = null
  }

  const toggle = () => {
    if (status === "recording") recorder.stop()
    else if (status === "idle") start()
  }

  return { isSupported: recorder.isSupported, status, toggle, stop }
}
