import { Button } from "@bayes-platform/app-ui/components/button"
import { Field, FieldError, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { zodResolver } from "@hookform/resolvers/zod"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { Controller, useForm } from "react-hook-form"
import { sessionLookupSchema } from "../schemas"

export type SessionLookupFormProps = {
  onSubmit: (agentSessionId: string) => void
}

/**
 * Opens a session by its id, which a reviewer pastes from a report or the activity log. The
 * field starts empty, as in the Studio of apps/web: the page keeps no session from a visit to
 * the next.
 */
export function SessionLookupForm({ onSubmit }: SessionLookupFormProps) {
  const { t } = useLingui()
  const id = useId()
  const form = useForm({
    resolver: zodResolver(sessionLookupSchema),
    defaultValues: { agentSessionId: "" },
  })
  return (
    <form
      onSubmit={form.handleSubmit((values) => onSubmit(values.agentSessionId))}
      className="flex max-w-xl items-start gap-2"
    >
      <Controller
        control={form.control}
        name="agentSessionId"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid} className="flex-1">
            <FieldLabel htmlFor={id}>
              <Trans>Session id</Trans>
            </FieldLabel>
            <Input
              {...field}
              id={id}
              aria-invalid={fieldState.invalid}
              placeholder={t`e.g. 3f2b8c1e-…`}
              autoComplete="off"
            />
            {fieldState.invalid ? (
              <FieldError>
                <Trans>Enter a valid session id.</Trans>
              </FieldError>
            ) : null}
          </Field>
        )}
      />
      {/* Level with the field, under its label. */}
      <Button type="submit" className="mt-7">
        <Trans comment="Opens the session whose id the person entered">Open</Trans>
      </Button>
    </form>
  )
}
