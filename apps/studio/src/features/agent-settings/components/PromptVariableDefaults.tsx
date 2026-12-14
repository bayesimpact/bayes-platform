import { Button } from "@bayes-platform/app-ui/components/button"
import { Field, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Trans, useLingui } from "@lingui/react/macro"
import { XIcon } from "lucide-react"
import { useId } from "react"
import { type Control, Controller } from "react-hook-form"
import type { AgentSettingsFormValues } from "../schemas"

export type PromptVariableDefaultsProps = {
  control: Control<AgentSettingsFormValues>
  /** The variables the instructions declare, in their order. */
  names: string[]
  isDisabled: boolean
}

/**
 * The default of each `{{variable}}` the instructions declare, right under the instructions and
 * saved with them. A variable left blank has no default.
 */
export function PromptVariableDefaults({
  control,
  names,
  isDisabled,
}: PromptVariableDefaultsProps) {
  const { t } = useLingui()
  const id = useId()
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">
          <Trans>Prompt variables</Trans>
        </h3>
        <p className="text-sm text-muted-foreground">
          <Trans>
            Default values for the variables the agent declares in its instructions. Used when a
            session starts without a value for one of them.
          </Trans>
        </p>
      </header>
      <div className="grid gap-4 @2xl:grid-cols-2">
        {names.map((name) => (
          <Controller
            key={name}
            control={control}
            name={`variables.${name}`}
            render={({ field }) => {
              // A variable just declared has no default yet.
              const value = field.value ?? ""
              return (
                <Field>
                  <FieldLabel htmlFor={`${id}-${name}`}>
                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                      {`{{ ${name} }}`}
                    </code>
                  </FieldLabel>
                  <div className="flex gap-2">
                    <Input
                      {...field}
                      value={value}
                      id={`${id}-${name}`}
                      disabled={isDisabled}
                      placeholder={t`Enter a value`}
                    />
                    {value.length > 0 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={isDisabled}
                        aria-label={t`Clear ${name}`}
                        onClick={() => field.onChange("")}
                      >
                        <XIcon aria-hidden />
                      </Button>
                    ) : null}
                  </div>
                </Field>
              )
            }}
          />
        ))}
      </div>
    </section>
  )
}
