import { SPEECH_MAX_SECONDS } from "@bayes-platform/chat-contracts"
import { useEffect, useRef, useState } from "react"

/** Why the recording could not start: the microphone was refused, or something else. */
export type RecorderFailure = "notAllowed" | "other"

/** Whether the browser can record the microphone. */
function canRecord(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.MediaRecorder === "function" &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  )
}

/** The microphone's stream, or why the browser refused it. */
async function openMicrophone(): Promise<MediaStream | RecorderFailure> {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (error) {
    const isRefused = error instanceof DOMException && error.name === "NotAllowedError"
    if (!isRefused) console.error("The microphone could not open:", error)
    return isRefused ? "notAllowed" : "other"
  }
}

type UseAudioRecorderOptions = {
  /** Called with the recording once it stops, unless it was cancelled. */
  onRecorded: (recording: Blob) => void
  onFailure: (failure: RecorderFailure) => void
}

/**
 * The microphone, recorded by the browser until the person stops it, or for two minutes at most.
 * The recording runs outside React, which an effect stops when the component leaves.
 * `isSupported` is false where the browser cannot record.
 */
export function useAudioRecorder({ onRecorded, onFailure }: UseAudioRecorderOptions) {
  const [isSupported] = useState(canRecord)
  const [isRecording, setIsRecording] = useState(false)
  const recorderRef = useRef<MediaRecorder | null>(null)
  // A cancelled recording stops like a finished one, and gives nothing.
  const isCancelledRef = useRef(false)

  // The recorder is the browser's, outside React: leaving the page drops the recording and
  // releases the microphone.
  useEffect(
    () => () => {
      isCancelledRef.current = true
      if (recorderRef.current?.state === "recording") recorderRef.current.stop()
    },
    [],
  )

  const start = async () => {
    if (recorderRef.current !== null) return
    isCancelledRef.current = false
    const microphone = await openMicrophone()
    if (typeof microphone === "string") {
      onFailure(microphone)
      return
    }
    const recorder = new MediaRecorder(microphone)
    const chunks: Blob[] = []
    const limit = setTimeout(() => {
      if (recorder.state === "recording") recorder.stop()
    }, SPEECH_MAX_SECONDS * 1000)
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    })
    recorder.addEventListener("stop", () => {
      clearTimeout(limit)
      for (const track of microphone.getTracks()) track.stop()
      recorderRef.current = null
      setIsRecording(false)
      if (isCancelledRef.current || chunks.length === 0) return
      onRecorded(new Blob(chunks, { type: recorder.mimeType }))
    })
    recorderRef.current = recorder
    recorder.start()
    setIsRecording(true)
  }

  const stop = () => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop()
  }

  const cancel = () => {
    isCancelledRef.current = true
    stop()
  }

  return { isSupported, isRecording, start, stop, cancel }
}
