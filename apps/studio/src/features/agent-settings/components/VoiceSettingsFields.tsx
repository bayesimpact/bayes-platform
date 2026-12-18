import type { AgentModelsOutputDto, SpeechTaskDto } from "@bayes-platform/studio-contracts"
import { type UseFormReturn, useWatch } from "react-hook-form"
import { type ModelChoice, speechOptionsOf, valueOfChoice } from "../model-choices"
import type { AgentSettingsFormValues } from "../schemas"
import { type VoiceChoice, type VoiceSetting, VoiceSettingsSection } from "./VoiceSettingsSection"

type VoiceFields = Pick<
  AgentSettingsFormValues,
  "dictationModel" | "dictationCustomModelId" | "readAloudModel" | "readAloudCustomModelId"
>

export type VoiceSettingsFieldsProps = {
  form: UseFormReturn<AgentSettingsFormValues>
  catalog: AgentModelsOutputDto
  /** The agent's voice when the panel opened: a model the workspace no longer offers stays listed. */
  openedWith: VoiceFields
  isDisabled: boolean
}

/** The model a task runs, or `null` when it is off. */
const choiceOf = (model: string | null, customModelId: string | null): ModelChoice | null =>
  model === null ? null : { model, customModelId }

/**
 * The voice of a conversation agent, in its Model tab: the dictation and the reading aloud, each
 * on the speech models the workspace offers for it. A task turned off saves no model.
 */
export function VoiceSettingsFields({
  form,
  catalog,
  openedWith,
  isDisabled,
}: VoiceSettingsFieldsProps) {
  const [dictationModel, dictationCustomModelId, readAloudModel, readAloudCustomModelId] = useWatch(
    {
      control: form.control,
      name: [
        "dictationModel",
        "dictationCustomModelId",
        "readAloudModel",
        "readAloudCustomModelId",
      ],
    },
  )

  const settingOf = (
    task: SpeechTaskDto,
    current: ModelChoice | null,
    opened: ModelChoice | null,
  ): VoiceSetting => ({
    options: speechOptionsOf(catalog, task, opened),
    value: current ? valueOfChoice(current) : null,
    isOn: current !== null,
  })

  /** The model a switch or a pick leaves the task on: none once it is off. */
  const pickedChoice = (options: VoiceSetting["options"], choice: VoiceChoice) =>
    choice.isOn ? (options.find((option) => option.value === choice.value)?.choice ?? null) : null

  const dictation = settingOf(
    "transcription",
    choiceOf(dictationModel, dictationCustomModelId),
    choiceOf(openedWith.dictationModel, openedWith.dictationCustomModelId),
  )
  const readAloud = settingOf(
    "synthesis",
    choiceOf(readAloudModel, readAloudCustomModelId),
    choiceOf(openedWith.readAloudModel, openedWith.readAloudCustomModelId),
  )

  return (
    <VoiceSettingsSection
      dictation={dictation}
      readAloud={readAloud}
      selfHostedBy={catalog.selfHostedBy}
      isDisabled={isDisabled}
      onDictationChange={(choice) => {
        const picked = pickedChoice(dictation.options, choice)
        form.setValue("dictationModel", picked?.model ?? null)
        form.setValue("dictationCustomModelId", picked?.customModelId ?? null)
      }}
      onReadAloudChange={(choice) => {
        const picked = pickedChoice(readAloud.options, choice)
        form.setValue("readAloudModel", picked?.model ?? null)
        form.setValue("readAloudCustomModelId", picked?.customModelId ?? null)
      }}
    />
  )
}
