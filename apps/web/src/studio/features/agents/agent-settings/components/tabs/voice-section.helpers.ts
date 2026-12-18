import {
  type AgentModelListDto,
  type SpeechModel,
  SpeechTask,
  type UpdateAgentSettingsModelDto,
} from "@bayes-platform/api-contracts"

/** A voice task of the agent, with the two fields of the form that hold its model. */
export const VOICE_TASKS = [
  {
    key: "dictation",
    task: SpeechTask.Transcription,
    modelField: "dictationModel",
    customModelField: "dictationCustomModelId",
  },
  {
    key: "readAloud",
    task: SpeechTask.Synthesis,
    modelField: "readAloudModel",
    customModelField: "readAloudCustomModelId",
  },
] as const satisfies ReadonlyArray<{
  key: string
  task: SpeechTask
  modelField: keyof UpdateAgentSettingsModelDto
  customModelField: keyof UpdateAgentSettingsModelDto
}>

export type VoiceTask = (typeof VOICE_TASKS)[number]

/** A speech model the agent can pick for one task: one of the platform or one the workspace added. */
export type VoiceOption = {
  value: string
  label: string
  model: SpeechModel
  customModelId: string | null
  addedByWorkspace: boolean
}

/** What the select holds for a choice: the custom model's id, or the platform model. */
export function toVoiceOptionValue(choice: {
  model: SpeechModel | null | undefined
  customModelId: string | null | undefined
}): string | null {
  if (!choice.model) return null
  return choice.customModelId ? `custom:${choice.customModelId}` : `platform:${choice.model}`
}

/** The models a workspace offers for a task: the platform's it turned on, then its own. */
export function voiceOptionsFor(catalog: AgentModelListDto, task: SpeechTask): VoiceOption[] {
  const platformOptions = catalog.speechModels
    .filter((speechModel) => speechModel.task === task && speechModel.isAvailable)
    .map((speechModel) => ({
      value: `platform:${speechModel.model}`,
      label: speechModel.displayName,
      model: speechModel.model,
      customModelId: null,
      addedByWorkspace: false,
    }))
  const customOptions = catalog.speechCustomModels
    .filter((customModel) => customModel.task === task)
    .map((customModel) => ({
      value: `custom:${customModel.id}`,
      label: customModel.name,
      model: customModel.baseModel,
      customModelId: customModel.id,
      addedByWorkspace: true,
    }))
  return [...platformOptions, ...customOptions]
}
