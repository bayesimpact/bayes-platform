import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { RadioGroup, RadioGroupItem } from "@bayes-platform/app-ui/components/radio-group"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import {
  type AgentMemoryModeDto,
  agentMemoryModeSchema,
  FOLLOW_UP_SUGGESTIONS_MAX,
} from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { Controller, type UseFormReturn, useWatch } from "react-hook-form"
import type { AgentSettingsFormValues } from "../schemas"
import { FillFormFields } from "./FillFormFields"

export type ToolsSettingsFieldsProps = {
  form: UseFormReturn<AgentSettingsFormValues>
  isDisabled: boolean
  /** Whether the project's agents can remember facts about a person. */
  hasMemory: boolean
}

/** What each memory mode does, in the words of its choice. */
const MEMORY_MODE_LABELS = {
  off: msg`Off`,
  ask: msg`Ask before saving`,
  auto: msg`Save automatically`,
} satisfies Record<AgentMemoryModeDto, MessageDescriptor>

/**
 * The optional tools of a conversation agent: the form it fills, the follow-up questions it
 * suggests after an answer, and its memory of the person, in a project whose agents have one.
 */
export function ToolsSettingsFields({ form, isDisabled, hasMemory }: ToolsSettingsFieldsProps) {
  const control = form.control
  const { i18n } = useLingui()
  const id = useId()
  const hasFollowUps = useWatch({ control, name: "followUpSuggestionsEnabled" })
  const maxQuestions = FOLLOW_UP_SUGGESTIONS_MAX
  return (
    <FieldGroup>
      <FillFormFields form={form} isDisabled={isDisabled} />
      {hasMemory ? (
        <Controller
          control={control}
          name="memoryMode"
          render={({ field }) => (
            <fieldset className="flex flex-col gap-3">
              <legend className="text-sm font-medium">
                <Trans>Memory</Trans>
              </legend>
              <RadioGroup
                value={field.value}
                disabled={isDisabled}
                onValueChange={(value) => {
                  const mode = agentMemoryModeSchema.safeParse(value)
                  if (mode.success) field.onChange(mode.data)
                }}
              >
                {agentMemoryModeSchema.options.map((mode) => (
                  <div key={mode} className="flex items-start gap-2">
                    <RadioGroupItem value={mode} id={`${id}-memory-${mode}`} />
                    <FieldLabel htmlFor={`${id}-memory-${mode}`} className="font-normal">
                      {i18n._(MEMORY_MODE_LABELS[mode])}
                    </FieldLabel>
                  </div>
                ))}
              </RadioGroup>
            </fieldset>
          )}
        />
      ) : null}
      <Controller
        control={control}
        name="followUpSuggestionsEnabled"
        render={({ field }) => (
          <Field orientation="horizontal">
            <Checkbox
              id={`${id}-follow-ups`}
              checked={field.value}
              disabled={isDisabled}
              onCheckedChange={(isChecked) => field.onChange(isChecked === true)}
            />
            <FieldLabel htmlFor={`${id}-follow-ups`} className="font-normal">
              <Trans>Suggest follow-up questions</Trans>
            </FieldLabel>
          </Field>
        )}
      />
      {hasFollowUps ? (
        <>
          <Controller
            control={control}
            name="followUpSuggestionsMax"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`${id}-follow-ups-max`}>
                  <Trans>Maximum per answer</Trans>
                </FieldLabel>
                <Input
                  id={`${id}-follow-ups-max`}
                  type="number"
                  min={1}
                  max={FOLLOW_UP_SUGGESTIONS_MAX}
                  value={Number.isNaN(field.value) ? "" : field.value}
                  disabled={isDisabled}
                  aria-invalid={fieldState.invalid}
                  onBlur={field.onBlur}
                  onChange={(event) => field.onChange(event.target.valueAsNumber)}
                />
                {fieldState.invalid ? (
                  <FieldError>
                    <Trans>Give a number from 1 to {maxQuestions}.</Trans>
                  </FieldError>
                ) : null}
              </Field>
            )}
          />
          <Controller
            control={control}
            name="followUpSuggestionsInstructions"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`${id}-follow-ups-instructions`}>
                  <Trans>Instructions</Trans>
                </FieldLabel>
                <Textarea
                  {...field}
                  id={`${id}-follow-ups-instructions`}
                  rows={3}
                  disabled={isDisabled}
                  aria-invalid={fieldState.invalid}
                />
                <FieldDescription>
                  <Trans>Optional. Tell the agent when and how to write the questions.</Trans>
                </FieldDescription>
              </Field>
            )}
          />
        </>
      ) : null}
    </FieldGroup>
  )
}
