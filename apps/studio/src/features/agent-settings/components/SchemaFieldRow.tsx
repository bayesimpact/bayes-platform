import { Button } from "@bayes-platform/app-ui/components/button"
import { Field, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Switch } from "@bayes-platform/app-ui/components/switch"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { ArrowDownIcon, ArrowUpIcon, Trash2Icon } from "lucide-react"
import { useId } from "react"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import {
  fieldTypeOf,
  SCHEMA_FIELD_TYPES,
  type SchemaField,
  type SchemaFieldType,
  withBound,
  withType,
} from "../output-schema"
import { SchemaChoicesEditor } from "./SchemaChoicesEditor"
import { SchemaRangeEditor } from "./SchemaRangeEditor"

export type SchemaFieldRowProps = {
  field: SchemaField
  isDisabled: boolean
  /** The place of the field in the order of the questions, when the author sets one. */
  position: number | null
  isFirst: boolean
  isLast: boolean
  onChange: (field: SchemaField) => void
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
}

const TYPE_LABELS = {
  string: msg({ message: "Text", comment: "The type of a field of a form" }),
  number: msg({ message: "Number", comment: "The type of a field of a form" }),
  boolean: msg({ message: "Yes / No", comment: "The type of a field of a form" }),
  array: msg({ message: "List", comment: "The type of a field of a form" }),
  enum: msg({ message: "Choice", comment: "The type of a field of a form" }),
} satisfies Record<SchemaFieldType, MessageDescriptor>

/**
 * One field of a form or an output, with what the Studio of apps/web edits of it: its name, its
 * type, the choices of a choice or the range of a number, what it is for, and whether it is
 * required. With an order of the questions, it shows its place and moves up or down.
 */
export function SchemaFieldRow({
  field,
  isDisabled,
  position,
  isFirst,
  isLast,
  onChange,
  onMove,
  onRemove,
}: SchemaFieldRowProps) {
  const { t, i18n } = useLingui()
  const id = useId()
  const name = field.name.trim() || t`Set field name`
  const type = fieldTypeOf(field)
  const choices = field.property.enum ?? []
  return (
    <li className="flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-end gap-2">
        {position === null ? null : (
          <span className="pb-2 text-sm text-muted-foreground tabular-nums">{position}</span>
        )}
        <Field className="min-w-40 flex-1">
          <FieldLabel htmlFor={`${id}-name`}>
            <Trans>Field name</Trans>
          </FieldLabel>
          <Input
            id={`${id}-name`}
            value={field.name}
            disabled={isDisabled}
            placeholder={t`e.g. country`}
            onChange={(event) => onChange({ ...field, name: event.target.value })}
          />
        </Field>
        <Field className="w-36">
          <FieldLabel>
            <Trans comment="The type of a field of a form: text, number, choice">Type</Trans>
          </FieldLabel>
          <ChoiceMenu
            label={t`Type`}
            // An object, which only the JSON holds, shows as it is until the person picks a type.
            value={type}
            placeholder={t({ message: "Object", comment: "The type of a field of a form" })}
            options={SCHEMA_FIELD_TYPES.map((fieldType) => ({
              value: fieldType,
              label: i18n._(TYPE_LABELS[fieldType]),
            }))}
            isDisabled={isDisabled}
            onChange={(fieldType) => {
              if (fieldType !== "object") onChange(withType(field, fieldType))
            }}
          />
        </Field>
      </div>
      {type === "enum" ? (
        <SchemaChoicesEditor
          values={choices}
          isDisabled={isDisabled}
          onChange={(values) =>
            onChange({ ...field, property: { ...field.property, enum: values } })
          }
        />
      ) : null}
      {type === "number" ? (
        <SchemaRangeEditor
          minimum={field.property.minimum}
          maximum={field.property.maximum}
          isDisabled={isDisabled}
          onChange={(bound, text) => onChange(withBound(field, bound, text))}
        />
      ) : null}
      <Field>
        <FieldLabel htmlFor={`${id}-description`}>
          <Trans>Description</Trans>
        </FieldLabel>
        <Textarea
          id={`${id}-description`}
          className="min-h-9 resize-none"
          value={field.property.description ?? ""}
          disabled={isDisabled}
          placeholder={t`Question or hint the assistant uses to fill this field`}
          onChange={(event) =>
            onChange({
              ...field,
              property: { ...field.property, description: event.target.value || undefined },
            })
          }
        />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Switch
            id={`${id}-required`}
            checked={field.isRequired}
            disabled={isDisabled}
            onCheckedChange={(isChecked) => onChange({ ...field, isRequired: isChecked })}
          />
          <FieldLabel htmlFor={`${id}-required`} className="font-normal">
            <Trans>Required</Trans>
          </FieldLabel>
        </div>
        <div className="flex gap-1">
          {position === null ? null : (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t`Move ${name} up`}
                disabled={isDisabled || isFirst}
                onClick={() => onMove(-1)}
              >
                <ArrowUpIcon aria-hidden />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t`Move ${name} down`}
                disabled={isDisabled || isLast}
                onClick={() => onMove(1)}
              >
                <ArrowDownIcon aria-hidden />
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t`Remove field`}
            className="text-muted-foreground hover:text-destructive"
            disabled={isDisabled}
            onClick={onRemove}
          >
            <Trash2Icon aria-hidden />
          </Button>
        </div>
      </div>
    </li>
  )
}
