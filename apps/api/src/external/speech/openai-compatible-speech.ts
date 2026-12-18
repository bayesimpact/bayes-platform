import { createOpenAI } from "@ai-sdk/openai"
import type { SpeechModelV3 } from "@ai-sdk/provider"
import { z } from "zod"
import type { AudioServerConfig, SpeechToText, TextToSpeech } from "./speech.ports"

function openAiClientFor(config: AudioServerConfig) {
  // A server with no key still gets one: the OpenAI client refuses to start without it.
  return createOpenAI({ baseURL: `${config.url}/v1`, apiKey: config.apiKey ?? "not-used" })
}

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
    form.append("language", language)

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
 * Speech on a server of the OpenAI audio API (`POST /v1/audio/speech`), through the speech model of
 * the AI SDK provider. The audio is MP3, which every browser plays.
 */
export class OpenAiCompatibleTextToSpeech implements TextToSpeech {
  private readonly model: SpeechModelV3
  private readonly voice: string | undefined

  constructor(config: AudioServerConfig) {
    this.model = openAiClientFor(config).speech(config.model)
    this.voice = config.voice ?? undefined
  }

  async synthesize({
    text,
    language,
    abortSignal,
  }: Parameters<TextToSpeech["synthesize"]>[0]): Promise<Uint8Array> {
    const result = await this.model.doGenerate({
      text,
      voice: this.voice,
      language,
      outputFormat: "mp3",
      abortSignal,
    })
    return typeof result.audio === "string" ? Buffer.from(result.audio, "base64") : result.audio
  }
}
