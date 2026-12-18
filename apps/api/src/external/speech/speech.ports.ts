import type { SpeechTask } from "@bayes-platform/api-contracts"

/** Turns a recording into text. The domain sees audio in, text out, and nothing of the server. */
export interface SpeechToText {
  transcribe(request: {
    audio: Uint8Array
    /** The container of the recording, without its codecs: `audio/webm`. */
    mimeType: string
    /** The language the person speaks, as an ISO 639-1 code: `fr`. Without it, the model hears it. */
    language?: string
    abortSignal?: AbortSignal
  }): Promise<string>
}

/** Reads a text aloud, in {@link SPOKEN_AUDIO_FORMAT}. */
export interface TextToSpeech {
  synthesize(request: {
    text: string
    /** The language of the text, as an ISO 639-1 code: `fr`. */
    language: string
    abortSignal?: AbortSignal
  }): Promise<Uint8Array>
}

/** The type of the audio a speech server makes: MP3, which every browser plays. */
export const SPOKEN_AUDIO_FORMAT = { mimeType: "audio/mpeg", extension: "mp3" } as const

/** A server of the OpenAI audio API (vLLM, vLLM-Omni): its base URL without /v1. */
export type AudioServer = { url: string; apiKey: string | null; voice: string | null }

/**
 * A server and the name it knows the model by. `autoLanguage`: the server reads the language of a
 * text itself when asked `Auto`, as the catalog says of the model.
 */
export type AudioServerConfig = AudioServer & { model: string; autoLanguage?: boolean }

/** Opens the speech servers. The tests swap it for fakes. */
export interface SpeechServers {
  /** The server of the platform for a task, null when the deployment has none. */
  platformServer(task: SpeechTask): AudioServer | null
  speechToText(config: AudioServerConfig): SpeechToText
  textToSpeech(config: AudioServerConfig): TextToSpeech
}

export const SPEECH_SERVERS = Symbol("SpeechServers")
