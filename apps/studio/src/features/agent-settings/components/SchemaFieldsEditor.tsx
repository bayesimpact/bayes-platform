import { Button } from "@bayes-platform/app-ui/components/button"
import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import { FieldLabel } from "@bayes-platform/app-ui/components/field"
import type { OutputJsonSchemaDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { PlusIcon } from "lucide-react"
import { useId, useState } from "react"
import {
  fieldsOf,
  fieldsProblemOf,
  hasQuestionOrder,
  moveField,
  newField,
  type SchemaField,
  schemaOf,
} from "../output-schema"
import { SchemaFieldRow } from "./SchemaFieldRow"

export type SchemaFieldsEditorProps = {
  schema: OutputJsonSchemaDto
  isDisabled: boolean
  /**
   * Whether the author may set the order of the questions: a form's agent asks its fields one
   * by one, where an extraction fills them all at once and has no order to keep.
   */
  hasOrdering: boolean
  onChange: (schema: OutputJsonSchemaDto) => void
}

/**
 * The fields of a form or an output, one card each. It keeps the fields as the person types
 * them, and gives the schema they make at each change: a field with a blank name, or with the
 * name of another, is left out until it is corrected.
 */
export function SchemaFieldsEditor({
  schema,
  isDisabled,
  hasOrdering,
  onChange,
}: SchemaFieldsEditorProps) {
  const id = useId()
  const [fields, setFields] = useState(() => fieldsOf(schema))
  const [isOrdered, setIsOrdered] = useState(() => hasOrdering && hasQuestionOrder(schema))
  const problem = fieldsProblemOf(fields)

  const handleFields = (next: SchemaField[]) => {
    setFields(next)
    onChange(schemaOf(next, isOrdered))
  }

  return (
    <div className="flex flex-col gap-3">
      {hasOrdering ? (
        <div className="flex items-start gap-2">
          <Checkbox
            id={`${id}-ordering`}
            className="mt-0.5"
            checked={isOrdered}
            disabled={isDisabled}
            onCheckedChange={(isChecked) => {
              setIsOrdered(isChecked === true)
              onChange(schemaOf(fields, isChecked === true))
            }}
          />
          <div className="flex flex-col gap-0.5">
            <FieldLabel htmlFor={`${id}-ordering`}>
              <Trans>Ask questions in this order</Trans>
            </FieldLabel>
            <p className="text-xs text-muted-foreground">
              <Trans>
                When on, the assistant asks for each field in the order below. Turn off to let it
                choose the order.
              </Trans>
            </p>
          </div>
        </div>
      ) : null}
      {fields.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          <Trans>No fields yet. Add a field to get started.</Trans>
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {fields.map((field, index) => (
            <SchemaFieldRow
              key={field.key}
              field={field}
              isDisabled={isDisabled}
              position={isOrdered ? index + 1 : null}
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
            <Trans>A field with no name is not saved: give every field a name.</Trans>
          ) : (
            <Trans>Two fields share a name: only the first one is saved.</Trans>
          )}
        </p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        disabled={isDisabled}
        onClick={() => handleFields([...fields, newField()])}
      >
        <PlusIcon data-icon="inline-start" aria-hidden />
        <Trans>Add field</Trans>
      </Button>
    </div>
  )
}
