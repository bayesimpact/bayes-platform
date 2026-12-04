import { Field, FieldError, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Switch } from "@bayes-platform/app-ui/components/switch"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { useId, useState } from "react"
import { type Control, Controller } from "react-hook-form"
import { EditableTextDiff } from "@/components/shared/EditableTextDiff"
import { TextDiff } from "@/components/shared/TextDiff"
import type { AgentSettingsFormValues } from "../schemas"

export type InstructionsFieldProps = {
  control: Control<AgentSettingsFormValues>
  isDisabled: boolean
  /**
   * The newest saved version, the one the draft started from: the advanced mode compares the
   * instructions with its own. `undefined` for an agent never saved, which has nothing to
   * compare with.
   */
  savedVersion: Pick<AgentVersionOutputDto, "revision" | "instructions"> | undefined
}

/** The file the instructions are highlighted as. */
const INSTRUCTIONS_FILE_NAME = "instructions.md"

/**
 * The instructions of the agent, with their length. The advanced mode puts their diff with the
 * last saved version in the place of the field, and the instructions are edited in it.
 */
export function InstructionsField({ control, isDisabled, savedVersion }: InstructionsFieldProps) {
  const { t } = useLingui()
  const id = useId()
  const [isAdvancedAsked, setIsAdvancedAsked] = useState(false)
  const savedInstructions = savedVersion?.instructions
  const revision = savedVersion?.revision
  return (
    <Controller
      control={control}
      name="instructions"
      render={({ field, fieldState }) => {
        const count = field.value.length
        // Offered once the agent has a saved version, even with no change. Nothing to show while
        // both texts are empty: the plain field takes them.
        const canCompare =
          savedInstructions !== undefined && (savedInstructions !== "" || field.value !== "")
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
            {isAdvanced && savedInstructions !== undefined ? (
              <>
                <p className="text-sm text-muted-foreground">
                  <Trans>
                    You compare the draft with v{revision}, the last saved version. Your changes go
                    to the draft.
                  </Trans>
                </p>
                {isDisabled ? (
                  <TextDiff
                    name={INSTRUCTIONS_FILE_NAME}
                    before={savedInstructions}
                    after={field.value}
                  />
                ) : (
                  <EditableTextDiff
                    // The editor keeps the text it was opened with: a newly saved version starts
                    // it again from the field, or the next key would bring the old text back.
                    key={savedInstructions}
                    name={INSTRUCTIONS_FILE_NAME}
                    before={savedInstructions}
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
