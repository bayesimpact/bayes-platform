import { SpeechModel } from "@bayes-platform/api-contracts"
import type { DataSource } from "typeorm"
import { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import type { IFileStorage } from "@/domains/documents/storage/file-storage.interface"
import { ProjectModel } from "@/external/llm/workspace-models/project-model.entity"
import type {
  AudioServerConfig,
  SpeechServers,
  SpeechToText,
  TextToSpeech,
} from "@/external/speech/speech.ports"
import type { AgentVoiceService } from "./agent-voice.service"

/** A bucket in memory: the paths a test uploads to, writes and deletes. */
export class InMemoryFileStorage {
  readonly files = new Map<string, Uint8Array>()
  readonly signedUploads: Array<{ storagePath: string; mimeType: string; contentLength: number }> =
    []

  /** What a browser does with a signed URL: it puts the bytes at the signed path. */
  upload(storagePath: string, content: Uint8Array): void {
    this.files.set(storagePath, content)
  }

  asFileStorage(): IFileStorage {
    return {
      buildStorageRelativePath: ({ connectScope, documentId, extension }) =>
        `${connectScope.organizationId}/${connectScope.projectId}/${documentId}.${extension}`,
      generateSignedUploadUrl: async (upload) => {
        this.signedUploads.push(upload)
        return `https://storage.example.com/upload/${this.signedUploads.length}`
      },
      fileExists: async (storagePath) => this.files.has(storagePath),
      readFile: async (storagePath) => {
        const content = this.files.get(storagePath)
        if (!content) throw new Error(`No file at ${storagePath}`)
        return Buffer.from(content)
      },
      writeFile: async ({ storageRelativePath, content }) => {
        this.files.set(storageRelativePath, content)
      },
      deleteFile: async (storagePath) => {
        this.files.delete(storagePath)
      },
      getTemporaryUrl: async (storagePath) => `https://storage.example.com/read/${storagePath}`,
    } as IFileStorage
  }
}

/** A transcription server that gives back a fixed text, or fails. */
export function fakeSpeechToText(result: { text: string } | { error: Error }) {
  const calls: Array<Parameters<SpeechToText["transcribe"]>[0]> = []
  const speechToText: SpeechToText = {
    transcribe: async (request) => {
      calls.push(request)
      if ("error" in result) throw result.error
      return result.text
    },
  }
  return { speechToText, calls }
}

/** A speech server that gives back fixed bytes, or fails. */
export function fakeTextToSpeech(result: { audio: Uint8Array } | { error: Error }) {
  const calls: Array<Parameters<TextToSpeech["synthesize"]>[0]> = []
  const textToSpeech: TextToSpeech = {
    synthesize: async (request) => {
      calls.push(request)
      if ("error" in result) throw result.error
      return result.audio
    },
  }
  return { textToSpeech, calls }
}

/** The voice of an agent, given its servers: null leaves a task off. */
export function fakeAgentVoice({
  speechToText = null,
  textToSpeech = null,
}: {
  speechToText?: SpeechToText | null
  textToSpeech?: TextToSpeech | null
}): AgentVoiceService {
  return {
    getAvailability: async () => ({
      dictation: speechToText !== null,
      readAloud: textToSpeech !== null,
    }),
    findSpeechToText: async () => speechToText,
    findTextToSpeech: async () => textToSpeech,
  } as unknown as AgentVoiceService
}

/**
 * The servers of a deployment whose platform runs both tasks, each answering with a fake. The
 * configs the agents open are kept, to check which server and model a call went to.
 */
export function fakeSpeechServers({
  speechToText,
  textToSpeech,
}: {
  speechToText: SpeechToText
  textToSpeech: TextToSpeech
}) {
  const opened: AudioServerConfig[] = []
  const speechServers: SpeechServers = {
    platformServer: () => ({ url: "https://speech.example.com", apiKey: null, voice: null }),
    speechToText: (config) => {
      opened.push(config)
      return speechToText
    },
    textToSpeech: (config) => {
      opened.push(config)
      return textToSpeech
    },
  }
  return { speechServers, opened }
}

/**
 * Gives an agent a voice: its version goes to production, dictates with Whisper, which its
 * workspace turns on, and reads aloud with the test voice.
 */
export async function giveAgentAVoice(
  dataSource: DataSource,
  { projectId, agentSettingsId }: { projectId: string; agentSettingsId: string },
): Promise<void> {
  await dataSource.getRepository(ProjectModel).save({
    projectId,
    model: SpeechModel.WhisperLargeV3Turbo,
    enabled: true,
  })
  await dataSource.getRepository(AgentSettings).update(agentSettingsId, {
    isProduction: true,
    dictationModel: SpeechModel.WhisperLargeV3Turbo,
    readAloudModel: SpeechModel._MockSynthesis,
  })
}
