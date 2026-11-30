import { Button } from "@bayes-platform/app-ui/components/button"
import type { OutputJsonSchemaDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { PlusIcon } from "lucide-react"
import { useState } from "react"
import {
  fieldsOf,
  fieldsProblemOf,
  moveField,
  newField,
  type SchemaField,
  schemaOf,
} from "../output-schema"
import { SchemaFieldRow } from "./SchemaFieldRow"

export type SchemaFieldsEditorProps = {
  schema: OutputJsonSchemaDto
  isDisabled: boolean
  hasOrdering: boolean
  onChange: (schema: OutputJsonSchemaDto) => void
}

/**
 * The fields of a form or an output, one card each. It keeps the fields as the person types
 * them, and gives the schema they make each time they make one: a blank name, or one used twice,
 * waits to be corrected.
 */
export function SchemaFieldsEditor({
  schema,
  isDisabled,
  hasOrdering,
  onChange,
}: SchemaFieldsEditorProps) {
  const [fields, setFields] = useState(() => fieldsOf(schema))
  const problem = fieldsProblemOf(fields)

  const handleFields = (next: SchemaField[]) => {
    setFields(next)
    if (fieldsProblemOf(next) === null) onChange(schemaOf(next, hasOrdering))
  }

  return (
    <div className="flex flex-col gap-3">
      {fields.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          <Trans>No fields yet. Add a field to get started.</Trans>
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {fields.map((field, index) => (
            <SchemaFieldRow
              key={field.key}
              field={field}
              isDisabled={isDisabled}
              hasOrdering={hasOrdering}
              isFirst={index === 0}
              isLast={index === fields.length - 1}
              onChange={(changed) =>
                handleFields(
                  fields.map((candidate) => (candidate.key === field.key ? changed : candidate)),
                )
              }
              onMove={(offset) => handleFields(moveField(fields, index, offset))}
              onRemove={() =>
                handleFields(fields.filter((candidate) => candidate.key !== field.key))
              }
            />
          ))}
        </ul>
      )}
      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {problem === "emptyName" ? (
            <Trans>Give every field a name: the fields are not saved until then.</Trans>
          ) : (
            <Trans>Two fields share a name: the fields are not saved until each has its own.</Trans>
          )}
        </p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        disabled={isDisabled}
        onClick={() => handleFields([...fields, newField(fields)])}
      >
        <PlusIcon data-icon="inline-start" aria-hidden />
        <Trans>Add field</Trans>
      </Button>
    </div>
  )
}
