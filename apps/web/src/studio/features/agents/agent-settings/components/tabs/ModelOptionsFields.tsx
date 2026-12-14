import { Input } from "@bayes-platform/ui/shad/input"
import { Label } from "@bayes-platform/ui/shad/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@bayes-platform/ui/shad/select"
import { useTranslation } from "react-i18next"
import {
  type ModelOptionFields,
  readModelOption,
  writeModelOption,
} from "@/common/features/agents/agent-model.helpers"

/**
 * The options of the selected model: a temperature, a thinking level, a zone, as its options
 * schema calls for. Presentational: the model tab owns the value and its validation.
 */
export function ModelOptionsFields({
  fields,
  value,
  onChange,
}: {
  fields: ModelOptionFields
  value: Record<string, unknown> | null
  onChange: (value: Record<string, unknown>) => void
}) {
  const { t } = useTranslation()
  const temperature = readModelOption(value, ["temperature"])
  const thinkingLevel = fields.thinkingLevel
    ? readModelOption(value, fields.thinkingLevel.path)
    : undefined
  // Without a pick, the call runs in the first zone the workspace allows.
  const storedLocation = fields.location ? readModelOption(value, fields.location.path) : undefined
  const location =
    typeof storedLocation === "string" ? storedLocation : fields.location?.locations[0]

  return (
    <>
      {fields.temperature && (
        <div className="grid content-start gap-2">
          <Label htmlFor="model-option-temperature">{t("agentSettings:props.temperature")}</Label>
          <Input
            id="model-option-temperature"
            type="number"
            step="0.01"
            min={fields.temperature.minimum}
            max={fields.temperature.maximum}
            placeholder={t("agentSettings:props.placeholders.temperature")}
            value={typeof temperature === "number" ? temperature : ""}
            onChange={(event) =>
              onChange(writeModelOption(value, ["temperature"], event.target.valueAsNumber))
            }
          />
        </div>
      )}

      {fields.thinkingLevel && (
        <div className="grid content-start gap-2">
          <Label htmlFor="model-option-thinking-level">
            {t("agentSettings:props.thinkingLevel")}
          </Label>
          <Select
            value={typeof thinkingLevel === "string" ? thinkingLevel : undefined}
            // Radix reports an empty value when the model changes and the new level was not in
            // the previous list (its hidden native select has no such option yet). Ignore it:
            // the form already holds the level of the new model.
            onValueChange={(level) =>
              level &&
              fields.thinkingLevel &&
              onChange(writeModelOption(value, fields.thinkingLevel.path, level))
            }
          >
            <SelectTrigger id="model-option-thinking-level">
              <SelectValue placeholder={t("agentSettings:props.placeholders.thinkingLevel")} />
            </SelectTrigger>
            <SelectContent>
              {fields.thinkingLevel.levels.map((level) => (
                <SelectItem key={level} value={level}>
                  {t(`agentSettings:props.thinkingLevels.${level}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {fields.location && (
        <div className="grid content-start gap-2">
          <Label htmlFor="model-option-location">{t("agentSettings:props.location")}</Label>
          <Select
            value={location}
            disabled={fields.location.locations.length < 2}
            onValueChange={(picked) =>
              picked &&
              fields.location &&
              onChange(writeModelOption(value, fields.location.path, picked))
            }
          >
            <SelectTrigger id="model-option-location">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {fields.location.locations.map((zone) => (
                <SelectItem key={zone} value={zone}>
                  {t(`agentSettings:props.locations.${zone}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </>
  )
}
