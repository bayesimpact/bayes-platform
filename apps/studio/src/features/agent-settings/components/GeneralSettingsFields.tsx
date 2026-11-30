import { Field, FieldError, FieldGroup, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { GREETING_MESSAGE_MAX_LENGTH } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { type Control, Controller, useWatch } from "react-hook-form"
import { extractPromptVariables } from "@/lib/prompt-variables"
import type { AgentSettingsFormValues } from "../schemas"

export type GeneralSettingsFieldsProps = {
  control: Control<AgentSettingsFormValues>
  isDisabled: boolean
  /** Whether the agent holds conversations, which open with a greeting. */
  hasGreeting: boolean
  /** Whether the project's playground asks the values of the agent's `{{variables}}`. */
  hasPromptVariables: boolean
}

/**
 * What the agent is told and how it opens a conversation: its instructions, its greeting, and
 * the default of each variable its instructions declare.
 */
export function GeneralSettingsFields({
  control,
  isDisabled,
  hasGreeting,
  hasPromptVariables,
}: GeneralSettingsFieldsProps) {
  const { i18n, t } = useLingui()
  const id = useId()
  const instructions = useWatch({ control, name: "instructions" })
  const variableNames = hasPromptVariables ? extractPromptVariables(instructions) : []
  const greetingLimit = new Intl.NumberFormat(i18n.locale).format(GREETING_MESSAGE_MAX_LENGTH)
  return (
    <FieldGroup>
      <Controller
        control={control}
        name="instructions"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={`${id}-instructions`}>
              <Trans>Instructions</Trans>
            </FieldLabel>
            <Textarea
              {...field}
              id={`${id}-instructions`}
              rows={12}
              disabled={isDisabled}
              aria-invalid={fieldState.invalid}
              placeholder={t`Enter instructions for the agent to follow when responding to user input`}
            />
          </Field>
        )}
      />
      {hasGreeting ? (
        <Controller
          control={control}
          name="greetingMessage"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${id}-greeting`}>
                <Trans>Greeting</Trans>
              </FieldLabel>
              <Textarea
                {...field}
                id={`${id}-greeting`}
                rows={3}
                disabled={isDisabled}
                aria-invalid={fieldState.invalid}
                placeholder={t`Optional greeting the agent sends first when a new conversation starts`}
              />
              {fieldState.invalid ? (
                <FieldError>
                  <Trans>The greeting holds {greetingLimit} characters at most.</Trans>
                </FieldError>
              ) : null}
            </Field>
          )}
        />
      ) : null}
      {variableNames.length > 0 ? (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-medium">
            <Trans>Prompt variables</Trans>
          </legend>
          <p className="text-sm text-muted-foreground">
            <Trans>
              Default values for the variables the agent declares in its instructions. Used when a
              session starts without a value for one of them.
            </Trans>
          </p>
          {variableNames.map((name) => (
            <Controller
              key={name}
              control={control}
              name={`variables.${name}`}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor={`${id}-variable-${name}`}>{name}</FieldLabel>
                  <Input
                    {...field}
                    // A variable just declared has no default yet.
                    value={field.value ?? ""}
                    id={`${id}-variable-${name}`}
                    disabled={isDisabled}
                  />
                </Field>
              )}
            />
          ))}
        </fieldset>
      ) : null}
    </FieldGroup>
  )
}
