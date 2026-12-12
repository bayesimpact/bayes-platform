import { Field, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { hasOwnKey } from "@bayes-platform/frontend-lib"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import { type ModelOptionFields, readModelOption, writeModelOption } from "@/lib/model-options"

export type ModelOptionsFieldsProps = {
  fields: ModelOptionFields
  value: Record<string, unknown>
  isDisabled: boolean
  /** Whether the temperature is out of the range the model takes. */
  isTemperatureInvalid?: boolean
  onChange: (value: Record<string, unknown>) => void
}

/** The names of the thinking levels the providers use; another level shows as the API names it. */
const THINKING_LEVEL_LABELS = {
  none: msg({ message: "None", comment: "A thinking level of a model" }),
  on: msg({
    message: "On",
    comment: "A thinking level of a model that thinks or does not, with no level between",
  }),
  minimal: msg({ message: "Minimal", comment: "A thinking level of a model" }),
  low: msg({ message: "Low", comment: "A thinking level of a model" }),
  medium: msg({ message: "Medium", comment: "A thinking level of a model" }),
  high: msg({ message: "High", comment: "A thinking level of a model" }),
} as const

/** The names of the zones a Gemini model runs in; another zone shows as the API names it. */
const LOCATION_LABELS = {
  eu: msg({ message: "Europe (EU)", comment: "A zone a model runs in" }),
  us: msg({ message: "United States", comment: "A zone a model runs in" }),
  global: msg({ message: "Global (no guarantee of location)", comment: "A zone a model runs in" }),
} as const

/**
 * The options of the agent's model: a temperature, a thinking level and a zone in menus, as the
 * model's options schema calls for. The form owns the value.
 */
export function ModelOptionsFields({
  fields,
  value,
  isDisabled,
  isTemperatureInvalid = false,
  onChange,
}: ModelOptionsFieldsProps) {
  const { i18n, t } = useLingui()
  const id = useId()
  const temperature = readModelOption(value, ["temperature"])
  const thinkingPath = fields.thinkingLevel?.path
  const thinkingLevel = thinkingPath ? readModelOption(value, thinkingPath) : undefined
  const locationPath = fields.location?.path
  const storedLocation = locationPath ? readModelOption(value, locationPath) : undefined
  // Without a pick, the call runs in the first zone the workspace allows.
  const location =
    typeof storedLocation === "string" ? storedLocation : (fields.location?.locations[0] ?? "")
  return (
    <>
      {fields.temperature ? (
        <Field data-invalid={isTemperatureInvalid}>
          <FieldLabel htmlFor={`${id}-temperature`}>
            <Trans>Temperature</Trans>
          </FieldLabel>
          <Input
            id={`${id}-temperature`}
            type="number"
            step="0.01"
            min={fields.temperature.minimum}
            max={fields.temperature.maximum}
            value={typeof temperature === "number" && !Number.isNaN(temperature) ? temperature : ""}
            disabled={isDisabled}
            aria-invalid={isTemperatureInvalid}
            placeholder={t`Enter temperature 0.0 - 2.0`}
            onChange={(event) =>
              onChange(writeModelOption(value, ["temperature"], event.target.valueAsNumber))
            }
          />
        </Field>
      ) : null}
      {fields.thinkingLevel && thinkingPath ? (
        <Field>
          <FieldLabel>
            <Trans>Thinking level</Trans>
          </FieldLabel>
          <ChoiceMenu
            label={t`Thinking level`}
            value={typeof thinkingLevel === "string" ? thinkingLevel : ""}
            placeholder={t`Select thinking level`}
            options={fields.thinkingLevel.levels.map((level) => ({
              value: level,
              label: hasOwnKey(THINKING_LEVEL_LABELS, level)
                ? i18n._(THINKING_LEVEL_LABELS[level])
                : level,
            }))}
            isDisabled={isDisabled}
            onChange={(level) => onChange(writeModelOption(value, thinkingPath, level))}
          />
        </Field>
      ) : null}
      {fields.location && locationPath ? (
        <Field>
          <FieldLabel>
            <Trans comment="The zone a model runs in">Zone</Trans>
          </FieldLabel>
          <ChoiceMenu
            label={t({ message: "Zone", comment: "The zone a model runs in" })}
            value={location}
            options={fields.location.locations.map((zone) => ({
              value: zone,
              label: hasOwnKey(LOCATION_LABELS, zone) ? i18n._(LOCATION_LABELS[zone]) : zone,
            }))}
            isDisabled={isDisabled || fields.location.locations.length < 2}
            onChange={(zone) => onChange(writeModelOption(value, locationPath, zone))}
          />
        </Field>
      ) : null}
    </>
  )
}
