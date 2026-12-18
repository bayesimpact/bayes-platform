/**
 * The speech models of the platform. A workspace offers them like the models that write answers,
 * and an agent picks one for each voice task: none leaves the task off. They run on servers of the
 * OpenAI audio API, the server of the platform or one the workspace added.
 */
export enum SpeechModel {
  WhisperLargeV3Turbo = "openai/whisper-large-v3-turbo",
  Qwen3Tts17BCustomVoice = "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice",
  /** The voice of the tests, as `AgentModel._Mock`: in no list, offered to every workspace. */
  _MockSynthesis = "mock-text-to-speech",
}

/** What a speech model does: turn a recording into text, or read a text aloud. */
export enum SpeechTask {
  Transcription = "transcription",
  Synthesis = "synthesis",
}

export type SpeechModelMetadata = {
  task: SpeechTask
  /** The name the apps show; the id stays visible beside it. */
  displayName: string
  /** The vendor the apps group the model under. */
  vendor: string
  /**
   * The server reads a `language` field in the OpenAI speech request, which the OpenAI API itself
   * does not take. The platform sends `Auto`: the server hears the language of each text.
   */
  takesAutoLanguage?: boolean
}

/** Exhaustive on purpose: a new value of `SpeechModel` fails to compile until it has an entry. */
export const SpeechModelCatalog: Record<SpeechModel, SpeechModelMetadata> = {
  [SpeechModel.WhisperLargeV3Turbo]: {
    task: SpeechTask.Transcription,
    displayName: "Whisper Large v3 Turbo",
    vendor: "OpenAI",
  },
  [SpeechModel.Qwen3Tts17BCustomVoice]: {
    task: SpeechTask.Synthesis,
    displayName: "Qwen3 TTS 1.7B",
    vendor: "Qwen",
    takesAutoLanguage: true,
  },
  [SpeechModel._MockSynthesis]: {
    task: SpeechTask.Synthesis,
    displayName: "Test voice",
    vendor: "Test",
  },
}

export function isSpeechModel(model: string): model is SpeechModel {
  return Object.hasOwn(SpeechModelCatalog, model)
}

/** The speech models of the platform that do `task`, in catalog order, without the test one. */
export function listSpeechModels(task?: SpeechTask): SpeechModel[] {
  return Object.values(SpeechModel).filter(
    (model) =>
      model !== SpeechModel._MockSynthesis &&
      (task === undefined || SpeechModelCatalog[model].task === task),
  )
}

/** A speech model as the agents of a workspace see it. */
export type AgentSpeechModelDto = {
  model: SpeechModel
  task: SpeechTask
  displayName: string
  vendor: string
  /** The workspace offers it and the platform has a server for it. */
  isAvailable: boolean
}

/** A speech model the workspace added on a server of its own. Its server is never sent. */
export type AgentSpeechCustomModelDto = {
  id: string
  name: string
  /** The speech model of the platform it runs. */
  baseModel: SpeechModel
  task: SpeechTask
}
