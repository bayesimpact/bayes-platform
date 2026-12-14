import { Field, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Trans } from "@lingui/react/macro"
import { useId } from "react"

export type SchemaRangeEditorProps = {
  minimum: number | undefined
  maximum: number | undefined
  isDisabled: boolean
  /** A bound as the person typed it: a blank clears it. */
  onChange: (bound: "minimum" | "maximum", text: string) => void
}

/** The range of a number field: either bound may be left blank, and that side has no limit. */
export function SchemaRangeEditor({
  minimum,
  maximum,
  isDisabled,
  onChange,
}: SchemaRangeEditorProps) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-2">
        <Field className="flex-1">
          <FieldLabel htmlFor={`${id}-minimum`} className="text-xs text-muted-foreground">
            <Trans comment="The lowest value a number field takes">Minimum</Trans>
          </FieldLabel>
          <Input
            id={`${id}-minimum`}
            type="number"
            value={minimum ?? ""}
            disabled={isDisabled}
            onChange={(event) => onChange("minimum", event.target.value)}
          />
        </Field>
        <Field className="flex-1">
          <FieldLabel htmlFor={`${id}-maximum`} className="text-xs text-muted-foreground">
            <Trans comment="The highest value a number field takes">Maximum</Trans>
          </FieldLabel>
          <Input
            id={`${id}-maximum`}
            type="number"
            value={maximum ?? ""}
            disabled={isDisabled}
            onChange={(event) => onChange("maximum", event.target.value)}
          />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">
        <Trans>Optional. Leave a bound empty to keep that side unbounded.</Trans>
      </p>
    </div>
  )
}
