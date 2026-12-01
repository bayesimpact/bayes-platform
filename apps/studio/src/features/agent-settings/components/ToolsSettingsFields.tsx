import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import {
  type AgentMemoryModeDto,
  agentMemoryModeSchema,
  FOLLOW_UP_SUGGESTIONS_INSTRUCTIONS_MAX_LENGTH,
  FOLLOW_UP_SUGGESTIONS_MAX,
} from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { Controller, type UseFormReturn, useWatch } from "react-hook-form"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import type { AgentSettingsFormValues } from "../schemas"
import { FillFormFields } from "./FillFormFields"
import { SwitchSetting } from "./SwitchSetting"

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

/** The numbers of follow-up questions an agent may suggest after one answer: 1 to the most. */
const FOLLOW_UP_COUNTS = Array.from({ length: FOLLOW_UP_SUGGESTIONS_MAX }, (_, index) =>
  String(index + 1),
)

/**
 * The optional tools of a conversation agent, one bordered card each, as the Studio of apps/web
 * lists them: the form it fills, the follow-up questions it suggests after an answer, and its
 * memory of the person, in a project whose agents have one.
 */
export function ToolsSettingsFields({ form, isDisabled, hasMemory }: ToolsSettingsFieldsProps) {
  const control = form.control
  const { i18n, t } = useLingui()
  const id = useId()
  const hasFollowUps = useWatch({ control, name: "followUpSuggestionsEnabled" })
  return (
    <div className="flex flex-col gap-4">
      <FillFormFields form={form} isDisabled={isDisabled} />

      <div className="flex flex-col gap-4 rounded-lg border p-4">
        <Controller
          control={control}
          name="followUpSuggestionsEnabled"
          render={({ field }) => (
            <SwitchSetting
              title={<Trans>Suggest follow-up questions</Trans>}
              description={
                <Trans>
                  After an answer, the agent can suggest short questions that the user can click to
                  continue the conversation.
                </Trans>
              }
              isChecked={field.value}
              isDisabled={isDisabled}
              onChange={field.onChange}
            />
          )}
        />
        {hasFollowUps ? (
          <>
            <Controller
              control={control}
              name="followUpSuggestionsMax"
              render={({ field }) => (
                <div className="flex items-center justify-between gap-4">
                  <FieldLabel>
                    <Trans>Maximum per answer</Trans>
                  </FieldLabel>
                  <ChoiceMenu
                    label={t`Maximum per answer`}
                    value={String(field.value)}
                    options={FOLLOW_UP_COUNTS.map((count) => ({ value: count, label: count }))}
                    className="w-24 shrink-0"
                    isDisabled={isDisabled}
                    onChange={(count) => field.onChange(Number(count))}
                  />
                </div>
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
                    disabled={isDisabled}
                    aria-invalid={fieldState.invalid}
                    maxLength={FOLLOW_UP_SUGGESTIONS_INSTRUCTIONS_MAX_LENGTH}
                    placeholder={t`For example: only when the answer contains a difficult term.`}
                  />
                  <FieldDescription>
                    <Trans>Optional. Tell the agent when and how to write the questions.</Trans>
                  </FieldDescription>
                  {fieldState.invalid ? (
                    <FieldError>
                      <Trans>These instructions are too long.</Trans>
                    </FieldError>
                  ) : null}
                </Field>
              )}
            />
          </>
        ) : null}
      </div>

      {hasMemory ? (
        <div className="rounded-lg border p-4">
          <Controller
            control={control}
            name="memoryMode"
            render={({ field }) => (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <FieldLabel>
                    <Trans>Memory</Trans>
                  </FieldLabel>
                  <FieldDescription>
                    <Trans>
                      Let the agent remember facts about each signed-in user between conversations.
                      Users see and delete what it remembers.
                    </Trans>
                  </FieldDescription>
                </div>
                <ChoiceMenu
                  label={t`Memory`}
                  value={field.value}
                  options={agentMemoryModeSchema.options.map((mode) => ({
                    value: mode,
                    label: i18n._(MEMORY_MODE_LABELS[mode]),
                  }))}
                  className="w-56 shrink-0"
                  isDisabled={isDisabled}
                  onChange={field.onChange}
                />
              </div>
            )}
          />
        </div>
      ) : null}
    </div>
  )
}
