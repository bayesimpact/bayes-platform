import { Field, FieldError, FieldGroup, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import {
  type AgentVersionOutputDto,
  GREETING_MESSAGE_MAX_LENGTH,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { type Control, Controller, useWatch } from "react-hook-form"
import { extractPromptVariables } from "@/lib/prompt-variables"
import type { AgentSettingsFormValues } from "../schemas"
import { GreetingsByLocaleFields } from "./GreetingsByLocaleFields"
import { InstructionsField } from "./InstructionsField"
import { PromptVariableDefaults } from "./PromptVariableDefaults"

export type GeneralSettingsFieldsProps = {
  control: Control<AgentSettingsFormValues>
  isDisabled: boolean
  /** Whether the agent holds conversations, which open with a greeting. */
  hasGreeting: boolean
  /** Whether the project's playground asks the values of the agent's `{{variables}}`. */
  hasPromptVariables: boolean
  /** The newest saved version of the agent, which the instructions are compared with. */
  savedVersion: Pick<AgentVersionOutputDto, "revision" | "instructions"> | undefined
}

/**
 * How the agent opens a conversation and what it is told, in the order of the Studio of
 * apps/web: its greeting, its instructions, and the default of each variable they declare.
 */
export function GeneralSettingsFields({
  control,
  isDisabled,
  hasGreeting,
  hasPromptVariables,
  savedVersion,
}: GeneralSettingsFieldsProps) {
  const { i18n, t } = useLingui()
  const id = useId()
  const instructions = useWatch({ control, name: "instructions" })
  const variableNames = hasPromptVariables ? extractPromptVariables(instructions) : []
  const numbers = new Intl.NumberFormat(i18n.locale)
  const max = numbers.format(GREETING_MESSAGE_MAX_LENGTH)
  return (
    <FieldGroup>
      {hasGreeting ? (
        <Controller
          control={control}
          name="greetingMessage"
          render={({ field, fieldState }) => {
            const current = numbers.format(field.value.length)
            return (
              <Field data-invalid={fieldState.invalid}>
                <div className="flex items-center gap-2">
                  <FieldLabel htmlFor={`${id}-greeting`}>
                    <Trans>Greeting</Trans>
                  </FieldLabel>
                  <span className="text-sm text-muted-foreground">
                    <Trans>
                      {current} / {max} characters
                    </Trans>
                  </span>
                </div>
                <Textarea
                  {...field}
                  id={`${id}-greeting`}
                  // Two lines tall when empty, then as tall as its text.
                  className="min-h-16 resize-none font-mono"
                  disabled={isDisabled}
                  aria-invalid={fieldState.invalid}
                  placeholder={t`Optional greeting the agent sends first when a new conversation starts`}
                />
                {fieldState.invalid ? (
                  <FieldError>
                    <Trans>The greeting holds {max} characters at most.</Trans>
                  </FieldError>
                ) : null}
              </Field>
            )
          }}
        />
      ) : null}
      {hasGreeting ? (
        <Controller
          control={control}
          name="greetingMessagesByLocale"
          render={({ field }) => (
            <GreetingsByLocaleFields
              value={field.value}
              onChange={field.onChange}
              isDisabled={isDisabled}
            />
          )}
        />
      ) : null}
      <InstructionsField control={control} isDisabled={isDisabled} savedVersion={savedVersion} />
      {variableNames.length > 0 ? (
        <PromptVariableDefaults control={control} names={variableNames} isDisabled={isDisabled} />
      ) : null}
    </FieldGroup>
  )
}
