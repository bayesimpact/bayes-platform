import { z } from "zod"
import {
  type AudioServerConfig,
  SPOKEN_AUDIO_FORMAT,
  type SpeechToText,
  type TextToSpeech,
} from "./speech.ports"

/**
 * Transcription on a server of the OpenAI audio API (`POST /v1/audio/transcriptions`). It asks for
 * the plain `json` format: the AI SDK asks for `verbose_json` and rejects the segments of vLLM,
 * whose `no_speech_prob` is null.
 */
export class OpenAiCompatibleSpeechToText implements SpeechToText {
  constructor(private readonly config: AudioServerConfig) {}

  async transcribe({
    audio,
    mimeType,
    language,
    abortSignal,
  }: Parameters<SpeechToText["transcribe"]>[0]): Promise<string> {
    const form = new FormData()
    form.append("model", this.config.model)
    // The server reads the format of the recording from the extension of its file name.
    form.append(
      "file",
      new Blob([Buffer.from(audio)], { type: mimeType }),
      `audio.${extensionOf(mimeType)}`,
    )
    form.append("response_format", "json")
    // Without a language, Whisper hears it: one forced on it translates what the person says.
    if (language) form.append("language", language)

    const response = await fetch(`${this.config.url}/v1/audio/transcriptions`, {
      method: "POST",
      headers: this.config.apiKey ? { Authorization: `Bearer ${this.config.apiKey}` } : {},
      body: form,
      signal: abortSignal,
    })
    if (!response.ok) {
      throw new Error(`The speech to text server answered ${response.status}.`)
    }
    const { text } = transcriptionSchema.parse(await response.json())
    return text.trim()
  }
}

const transcriptionSchema = z.object({ text: z.string() })

function extensionOf(mimeType: string): string {
  const subtype = mimeType.split("/")[1] ?? "webm"
  return subtype === "mpeg" ? "mp3" : subtype
}

/**
 * Speech on a server of the OpenAI audio API (`POST /v1/audio/speech`). The audio is MP3, which
 * every browser plays. A direct request, as the transcription: the AI SDK sends no `language`, which
 * some servers (Qwen3-TTS on vLLM-Omni) read. They get `Auto`: a reply may not be in the language
 * of the app, and these servers know a short list of languages only.
 */
export class OpenAiCompatibleTextToSpeech implements TextToSpeech {
  constructor(private readonly config: AudioServerConfig) {}

  async synthesize({
    text,
    abortSignal,
  }: Parameters<TextToSpeech["synthesize"]>[0]): Promise<Uint8Array> {
    const response = await fetch(`${this.config.url}/v1/audio/speech`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(this.config.apiKey ? { Authorization: `Bearer ${this.config.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: this.config.model,
        input: text,
        response_format: SPOKEN_AUDIO_FORMAT.extension,
        ...(this.config.voice ? { voice: this.config.voice } : {}),
        ...(this.config.autoLanguage ? { language: "Auto" } : {}),
      }),
      signal: abortSignal,
    })
    if (!response.ok) {
      throw new Error(`The text to speech server answered ${response.status}.`)
    }
    return new Uint8Array(await response.arrayBuffer())
  }
}
