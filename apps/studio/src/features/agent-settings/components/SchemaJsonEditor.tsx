import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import type { OutputJsonSchemaDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useId, useState } from "react"
import { readOutputSchema } from "../output-schema"

export type SchemaJsonEditorProps = {
  /** The stored schema, whatever it holds. */
  value: Record<string, unknown> | string | undefined
  isDisabled: boolean
  onChange: (schema: OutputJsonSchemaDto | string) => void
}

/** The text a JSON value reads as, or `undefined` when it is not JSON. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    // Not JSON yet: the person is still typing.
    return undefined
  }
}

/**
 * A form or an output as JSON Schema, for what the field editor does not show: the choices of a
 * field, its range, the elements of a list. A text that is not a schema yet waits to be
 * corrected, and the last schema stays saved.
 */
export function SchemaJsonEditor({ value, isDisabled, onChange }: SchemaJsonEditorProps) {
  const id = useId()
  const [text, setText] = useState(() =>
    typeof value === "string" ? value : JSON.stringify(value ?? {}, null, 2),
  )
  const isSchema = readOutputSchema(parseJson(text)) !== null
  return (
    <Field data-invalid={!isSchema}>
      <FieldLabel htmlFor={id}>
        <Trans>JSON Schema</Trans>
      </FieldLabel>
      <Textarea
        id={id}
        rows={14}
        className="font-mono text-xs"
        value={text}
        disabled={isDisabled}
        aria-invalid={!isSchema}
        spellCheck={false}
        onChange={(event) => {
          setText(event.target.value)
          const schema = readOutputSchema(parseJson(event.target.value))
          onChange(schema ?? event.target.value)
        }}
      />
      {isSchema ? (
        <FieldDescription>
          <Trans>
            An object with its properties: each one has a type, and may have a description, the
            values it accepts (enum), a range, or the type of its elements (items).
          </Trans>
        </FieldDescription>
      ) : (
        <FieldError>
          <Trans>Output JSON schema must be a valid JSON object</Trans>
        </FieldError>
      )}
    </Field>
  )
}
