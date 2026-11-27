import { useChat } from "@caseai-connect/chat"
import { useSpeechRecognition } from "@caseai-connect/frontend-lib"
import { useLingui } from "@lingui/react/macro"
import { useRef } from "react"
import { toast } from "sonner"

type UseDictationOptions = {
  content: string
  onContentChange: (content: string) => void
}

/**
 * Dictation into the message box, in the app's language: what the person says joins what they
 * wrote before they started, as they say it.
 */
export function useDictation({ content, onContentChange }: UseDictationOptions) {
  const { t, i18n } = useLingui()
  const chat = useChat()
  // What the box held when the dictation started, which the spoken words follow.
  const prefixRef = useRef("")
  // Stopped by the person or a sent message: a late word must not write the box again.
  const isActiveRef = useRef(false)
  const recognition = useSpeechRecognition({
    language: chat.speechLanguageOf(i18n.locale),
    onTranscript: (transcript) => {
      if (!isActiveRef.current || transcript === "") return
      onContentChange(`${prefixRef.current}${transcript}`)
    },
    onFailure: (failure) =>
      toast.error(
        failure === "notAllowed"
          ? t(chat.texts.microphoneRefused)
          : t`The dictation stopped. Try again.`,
      ),
  })

  const start = () => {
    const written = content.trimEnd()
    prefixRef.current = written === "" ? "" : `${written} `
    isActiveRef.current = true
    recognition.start()
  }

  const stop = () => {
    isActiveRef.current = false
    recognition.stop()
  }

  return {
    isSupported: recognition.isSupported,
    isListening: recognition.isListening,
    toggle: () => (recognition.isListening ? stop() : start()),
    stop,
  }
}
