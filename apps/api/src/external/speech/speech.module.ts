import { SpeechTask } from "@bayes-platform/api-contracts"
import { Module } from "@nestjs/common"
import {
  OpenAiCompatibleSpeechToText,
  OpenAiCompatibleTextToSpeech,
} from "./openai-compatible-speech"
import { type AudioServer, SPEECH_SERVERS, type SpeechServers } from "./speech.ports"

/**
 * The server of the platform for one task, from `<PREFIX>_URL` (base URL without /v1),
 * `<PREFIX>_API_KEY` and `<PREFIX>_VOICE`. Null when the URL is missing.
 */
export function readPlatformAudioServer(prefix: string): AudioServer | null {
  const url = process.env[`${prefix}_URL`]?.trim()
  if (!url) return null
  return {
    url: url.replace(/\/+$/, ""),
    apiKey: process.env[`${prefix}_API_KEY`]?.trim() || null,
    voice: process.env[`${prefix}_VOICE`]?.trim() || null,
  }
}

/** The prefix of the environment variables of the server of the platform for each task. */
const PLATFORM_SERVER_PREFIXES: Record<SpeechTask, string> = {
  [SpeechTask.Transcription]: "SPEECH_TO_TEXT",
  [SpeechTask.Synthesis]: "TEXT_TO_SPEECH",
}

/**
 * The speech servers: the server of the platform for each task, read from the environment once,
 * and the servers of the OpenAI audio API the agents call, the platform's or a workspace's.
 */
@Module({
  providers: [
    {
      provide: SPEECH_SERVERS,
      useFactory: (): SpeechServers => {
        const platformServers = {
          [SpeechTask.Transcription]: readPlatformAudioServer(
            PLATFORM_SERVER_PREFIXES[SpeechTask.Transcription],
          ),
          [SpeechTask.Synthesis]: readPlatformAudioServer(
            PLATFORM_SERVER_PREFIXES[SpeechTask.Synthesis],
          ),
        }
        return {
          platformServer: (task) => platformServers[task],
          speechToText: (config) => new OpenAiCompatibleSpeechToText(config),
          textToSpeech: (config) => new OpenAiCompatibleTextToSpeech(config),
        }
      },
    },
  ],
  exports: [SPEECH_SERVERS],
})
export class SpeechModule {}
