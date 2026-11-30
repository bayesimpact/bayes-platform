import { Button } from "@bayes-platform/app-ui/components/button"
import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import { Field, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { type OutputFieldTypeDto, outputFieldTypeSchema } from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { ArrowDownIcon, ArrowUpIcon, Trash2Icon } from "lucide-react"
import { useId } from "react"
import { type SchemaField, withType } from "../output-schema"
import { ChoiceMenu } from "./ChoiceMenu"

export type SchemaFieldRowProps = {
  field: SchemaField
  isDisabled: boolean
  /** Whether the fields have an order the person sets: those of a form do. */
  hasOrdering: boolean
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
  object: msg({ message: "Object", comment: "The type of a field of a form" }),
} satisfies Record<OutputFieldTypeDto, MessageDescriptor>

/** One field of a form or an output: its name, its type, what it is for, and whether it is required. */
export function SchemaFieldRow({
  field,
  isDisabled,
  hasOrdering,
  isFirst,
  isLast,
  onChange,
  onMove,
  onRemove,
}: SchemaFieldRowProps) {
  const { t, i18n } = useLingui()
  const id = useId()
  const name = field.name
  return (
    <li className="flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex items-end gap-2">
        <Field className="min-w-0 flex-1">
          <FieldLabel htmlFor={`${id}-name`}>
            <Trans>Field name</Trans>
          </FieldLabel>
          <Input
            id={`${id}-name`}
            value={field.name}
            disabled={isDisabled}
            onChange={(event) => onChange({ ...field, name: event.target.value })}
          />
        </Field>
        <ChoiceMenu
          label={t`Type of ${name}`}
          value={field.property.type}
          options={outputFieldTypeSchema.options.map((type) => ({
            value: type,
            label: i18n._(TYPE_LABELS[type]),
          }))}
          isDisabled={isDisabled}
          onChange={(type) => onChange(withType(field, type))}
        />
      </div>
      <Field>
        <FieldLabel htmlFor={`${id}-description`}>
          <Trans>Description</Trans>
        </FieldLabel>
        <Input
          id={`${id}-description`}
          value={field.property.description ?? ""}
          disabled={isDisabled}
          onChange={(event) =>
            onChange({
              ...field,
              property: { ...field.property, description: event.target.value || undefined },
            })
          }
        />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Field orientation="horizontal" className="w-auto">
          <Checkbox
            id={`${id}-required`}
            checked={field.isRequired}
            disabled={isDisabled}
            onCheckedChange={(isChecked) => onChange({ ...field, isRequired: isChecked === true })}
          />
          <FieldLabel htmlFor={`${id}-required`} className="font-normal">
            <Trans>Required</Trans>
          </FieldLabel>
        </Field>
        <div className="flex gap-1">
          {hasOrdering ? (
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
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t`Remove ${name}`}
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
