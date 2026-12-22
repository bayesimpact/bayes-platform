import { Field, FieldError, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Switch } from "@bayes-platform/app-ui/components/switch"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { useId, useState } from "react"
import { type Control, Controller } from "react-hook-form"
import { EditableTextDiff } from "@/components/shared/EditableTextDiff"
import { TextDiff } from "@/components/shared/TextDiff"
import type { AgentSettingsFormValues } from "../schemas"

export type InstructionsFieldProps = {
  control: Control<AgentSettingsFormValues>
  isDisabled: boolean
  /** The latest saved version, or the initial draft when the editor opened. */
  comparison: { instructions: string; revision?: number }
}

/** The file the instructions are highlighted as. */
const INSTRUCTIONS_FILE_NAME = "instructions.md"

/**
 * The instructions of the agent, with their length. The advanced mode puts their diff with the
 * reference text in the place of the field, and the instructions are edited in it.
 */
export function InstructionsField({ control, isDisabled, comparison }: InstructionsFieldProps) {
  const { t } = useLingui()
  const id = useId()
  const [isAdvancedAsked, setIsAdvancedAsked] = useState(false)
  const { instructions: before, revision } = comparison
  return (
    <Controller
      control={control}
      name="instructions"
      render={({ field, fieldState }) => {
        const count = field.value.length
        const canCompare = before !== "" || field.value !== ""
        const isAdvanced = isAdvancedAsked && canCompare
        return (
          <Field data-invalid={fieldState.invalid}>
            <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <div className="flex items-center gap-2">
                <FieldLabel htmlFor={`${id}-instructions`}>
                  <Trans>Instructions</Trans>
                </FieldLabel>
                <span className="text-sm text-muted-foreground">
                  <Plural value={count} one="# character" other="# characters" />
                </span>
              </div>
              {canCompare ? (
                <div className="flex items-center gap-2">
                  <Switch
                    id={`${id}-advanced`}
                    checked={isAdvanced}
                    onCheckedChange={setIsAdvancedAsked}
                  />
                  <FieldLabel htmlFor={`${id}-advanced`}>
                    <Trans>Advanced mode</Trans>
                  </FieldLabel>
                </div>
              ) : null}
            </div>
            {isAdvanced ? (
              <>
                <p className="text-sm text-muted-foreground">
                  {revision === undefined ? (
                    <Trans>
                      Changes are compared with the instructions when you opened the editor.
                    </Trans>
                  ) : (
                    <Trans>
                      You compare the draft with v{revision}, the last saved version. Your changes
                      go to the draft.
                    </Trans>
                  )}
                </p>
                {isDisabled ? (
                  <TextDiff name={INSTRUCTIONS_FILE_NAME} before={before} after={field.value} />
                ) : (
                  <EditableTextDiff
                    // The editor keeps the text it was opened with: a newly saved version starts
                    // it again from the field, or the next key would bring the old text back.
                    key={before}
                    name={INSTRUCTIONS_FILE_NAME}
                    before={before}
                    after={field.value}
                    onChange={field.onChange}
                  />
                )}
              </>
            ) : (
              <Textarea
                {...field}
                id={`${id}-instructions`}
                // It grows with its text, with no height limit: the panel scrolls, not the field.
                className="min-h-40 resize-none font-mono"
                disabled={isDisabled}
                aria-invalid={fieldState.invalid}
                placeholder={t`Enter instructions for the agent to follow when responding to user input`}
              />
            )}
            {fieldState.invalid ? (
              <FieldError>
                <Trans>Instructions are required</Trans>
              </FieldError>
            ) : null}
          </Field>
        )
      }}
    />
  )
}
