import { Field, FieldError, FieldGroup, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import type { ProjectParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useId } from "react"
import { RETRIEVAL_SCOPE_VARIABLE } from "../retrieval-scope"
import { RetrievalScopeField } from "./RetrievalScopeField"

/** A variable the instructions declare, with what the person typed and its default. */
export type PromptVariableField = {
  name: string
  value: string
  /** The default of the version's settings, or `null` when it has none. */
  defaultValue: string | null
  /** Whether to say that it needs a value: it has none, nor a default, and the person tried to send. */
  isMissing: boolean
}

export type PromptVariablesFieldsProps = {
  /** The project of the agent, whose document tags give the scopes of `{{retrieval_scope}}`. */
  project: ProjectParamsDto
  fields: PromptVariableField[]
  /** The tags the version's document search keeps to. */
  corpusTagIds: readonly string[]
  onChange: (name: string, value: string) => void
}

/**
 * The values of the `{{variables}}` the playground's version declares, asked before a
 * conversation starts. A field left blank takes the version's default, shown in its place.
 * `{{retrieval_scope}}` is a choice among the workspace's scopes (`RetrievalScopeField`).
 */
export function PromptVariablesFields({
  project,
  fields,
  corpusTagIds,
  onChange,
}: PromptVariablesFieldsProps) {
  const id = useId()
  return (
    <section className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        <Trans>
          The instructions of this version use variables. A field left blank takes its default.
        </Trans>
      </p>
      <FieldGroup>
        {fields.map((field) =>
          field.name === RETRIEVAL_SCOPE_VARIABLE ? (
            <RetrievalScopeField
              key={field.name}
              project={project}
              value={field.value}
              defaultValue={field.defaultValue}
              isMissing={field.isMissing}
              corpusTagIds={corpusTagIds}
              onChange={(value) => onChange(field.name, value)}
            />
          ) : (
            <Field key={field.name} data-invalid={field.isMissing}>
              <FieldLabel htmlFor={`${id}-${field.name}`}>{field.name}</FieldLabel>
              <Input
                id={`${id}-${field.name}`}
                value={field.value}
                placeholder={field.defaultValue ?? undefined}
                aria-invalid={field.isMissing}
                onChange={(event) => onChange(field.name, event.target.value)}
              />
              {field.isMissing ? (
                <FieldError>
                  <Trans>This variable has no default: give it a value.</Trans>
                </FieldError>
              ) : null}
            </Field>
          ),
        )}
      </FieldGroup>
    </section>
  )
}
