import { Field, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Trans } from "@lingui/react/macro"
import { type ReactNode, useId } from "react"
import type { ModelOption } from "../model-choices"
import { ModelPicker } from "./ModelPicker"
import { SettingsSection } from "./SettingsSection"
import { SwitchSetting } from "./SwitchSetting"

/** One half of the voice for the agent: the models the workspace offers for it, and the agent's choice. */
export type VoiceSetting = {
  /** The speech models the workspace turned on for this task: none leaves the switch off. */
  options: ModelOption[]
  /** The value of the model the agent uses, among the options. */
  value: string | null
  isOn: boolean
}

/** What a switch or a pick changes. */
export type VoiceChoice = Pick<VoiceSetting, "isOn" | "value">

export type VoiceSettingsSectionProps = {
  dictation: VoiceSetting
  readAloud: VoiceSetting
  /** Who runs the self-hosted models, for their badge, when the platform says. */
  selfHostedBy: string | null
  isDisabled: boolean
  onDictationChange: (choice: VoiceChoice) => void
  onReadAloudChange: (choice: VoiceChoice) => void
}

/**
 * The voice of the agent, under its model: the person may dictate their message, and hear a
 * reply. Each switch needs a speech model of the workspace: once on, it shows the model it uses,
 * in the same list as the model of the answers. Without a model, it stays off and says who turns
 * one on.
 */
export function VoiceSettingsSection({
  dictation,
  readAloud,
  selfHostedBy,
  isDisabled,
  onDictationChange,
  onReadAloudChange,
}: VoiceSettingsSectionProps) {
  return (
    <SettingsSection
      title={<Trans>Voice</Trans>}
      description={<Trans>Lets people talk to the agent and listen to its replies.</Trans>}
    >
      <VoiceTask
        title={<Trans>Dictation</Trans>}
        description={<Trans>A microphone in the message box turns speech into text.</Trans>}
        noModel={
          <Trans>
            The workspace has no transcription model. An administrator of the platform can turn one
            on.
          </Trans>
        }
        modelLabel={<Trans>Transcription model</Trans>}
        setting={dictation}
        selfHostedBy={selfHostedBy}
        isDisabled={isDisabled}
        onChange={onDictationChange}
      />
      <VoiceTask
        className="border-t pt-4"
        title={<Trans>Read replies aloud</Trans>}
        description={<Trans>A button under each reply reads it aloud.</Trans>}
        noModel={
          <Trans>
            The workspace has no speech synthesis model. An administrator of the platform can turn
            one on.
          </Trans>
        }
        modelLabel={<Trans>Voice model</Trans>}
        setting={readAloud}
        selfHostedBy={selfHostedBy}
        isDisabled={isDisabled}
        onChange={onReadAloudChange}
      />
    </SettingsSection>
  )
}

type VoiceTaskProps = {
  title: ReactNode
  description: ReactNode
  noModel: ReactNode
  modelLabel: ReactNode
  setting: VoiceSetting
  selfHostedBy: string | null
  isDisabled: boolean
  className?: string
  onChange: (choice: VoiceChoice) => void
}

/** A switch, then the model it uses once it is on. Turned on, it takes the first model offered. */
function VoiceTask({
  title,
  description,
  noModel,
  modelLabel,
  setting,
  selfHostedBy,
  isDisabled,
  className,
  onChange,
}: VoiceTaskProps) {
  const id = useId()
  const hasModel = setting.options.length > 0
  const isOn = hasModel && setting.isOn
  const value = setting.value ?? setting.options[0]?.value ?? ""
  return (
    <div className={className}>
      <SwitchSetting
        title={title}
        description={hasModel ? description : noModel}
        isChecked={isOn}
        isDisabled={isDisabled || !hasModel}
        onChange={(isChecked) => onChange({ isOn: isChecked, value })}
      />
      {isOn ? (
        <Field className="mt-3 @2xl:max-w-[calc(50%-0.5rem)]">
          <FieldLabel htmlFor={`${id}-model`}>{modelLabel}</FieldLabel>
          <ModelPicker
            id={`${id}-model`}
            options={setting.options}
            value={value}
            selfHostedBy={selfHostedBy}
            isDisabled={isDisabled}
            onChange={(option) => onChange({ isOn: true, value: option.value })}
          />
        </Field>
      ) : null}
    </div>
  )
}
