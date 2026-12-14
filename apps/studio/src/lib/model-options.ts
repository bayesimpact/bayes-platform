import { isRecord } from "./is-record"

/**
 * The names a provider gives its thinking level: `thinkingLevel` (Gemini), `reasoningEffort`
 * (OpenAI), `effort` (Claude). The form shows them all as one thinking level field.
 */
const THINKING_LEVEL_KEYS: readonly string[] = ["thinkingLevel", "reasoningEffort", "effort"]

/**
 * The option fields a model offers, read from the JSON Schema of its options: a temperature when
 * it takes one, a thinking level with the levels it accepts when it has one. A model may have
 * either, both, or none.
 */
export type ModelOptionFields = {
  temperature?: { minimum?: number; maximum?: number }
  thinkingLevel?: { path: string[]; levels: string[] }
  /** The zone of a Gemini model, among the ones the workspace allows (the first is the default). */
  location?: { path: string[]; locations: string[] }
}

/** Where a Gemini model keeps its zone in its options. */
const LOCATION_PATH = ["providerOptions", "vertex", "location"]

const numberOrUndefined = (value: unknown): number | undefined =>
  typeof value === "number" ? value : undefined

/** The path to the thinking level property, wherever the provider nests it, and its levels. */
function findThinkingLevel(
  schema: Record<string, unknown>,
  path: string[],
): ModelOptionFields["thinkingLevel"] {
  const properties = isRecord(schema.properties) ? schema.properties : {}
  for (const [key, property] of Object.entries(properties)) {
    if (!isRecord(property)) continue
    if (THINKING_LEVEL_KEYS.includes(key) && Array.isArray(property.enum)) {
      return { path: [...path, key], levels: property.enum.map(String) }
    }
    const nested = findThinkingLevel(property, [...path, key])
    if (nested) return nested
  }
  return undefined
}

/** Whether the JSON Schema of a model's options holds a property at `path`. */
function hasSchemaProperty(schema: Record<string, unknown>, path: string[]): boolean {
  let current: unknown = schema
  for (const key of path) {
    const properties = isRecord(current) && isRecord(current.properties) ? current.properties : {}
    if (!Object.hasOwn(properties, key)) return false
    current = properties[key]
  }
  return true
}

/**
 * The option fields of a model, from the JSON Schema of its options, and the zones the workspace
 * allows it in when it takes one.
 */
export function describeModelOptionFields(
  optionsSchema: Record<string, unknown>,
  locations: readonly string[] | null = null,
): ModelOptionFields {
  const properties = isRecord(optionsSchema.properties) ? optionsSchema.properties : {}
  const temperature = Object.hasOwn(properties, "temperature") ? properties.temperature : undefined
  const thinkingLevel = findThinkingLevel(optionsSchema, [])
  return {
    ...(isRecord(temperature) && temperature.type === "number"
      ? {
          temperature: {
            minimum: numberOrUndefined(temperature.minimum),
            maximum: numberOrUndefined(temperature.maximum),
          },
        }
      : {}),
    ...(thinkingLevel ? { thinkingLevel } : {}),
    ...(locations && locations.length > 0 && hasSchemaProperty(optionsSchema, LOCATION_PATH)
      ? { location: { path: LOCATION_PATH, locations: [...locations] } }
      : {}),
  }
}

/** The value at `path` in the options of a model, if any. */
export function readModelOption(options: Record<string, unknown>, path: string[]): unknown {
  let value: unknown = options
  for (const key of path) {
    if (!isRecord(value) || !Object.hasOwn(value, key)) return undefined
    value = value[key]
  }
  return value
}

/** The thinking level of options, under the name their provider gives it, wherever it is nested. */
function findThinkingLevelValue(options: Record<string, unknown>): string | undefined {
  for (const [key, value] of Object.entries(options)) {
    if (THINKING_LEVEL_KEYS.includes(key) && typeof value === "string") return value
    const nested = isRecord(value) ? findThinkingLevelValue(value) : undefined
    if (nested !== undefined) return nested
  }
  return undefined
}

/**
 * The options a model starts on when the person picks it in place of another: its defaults,
 * since the options of another model may not fit, with the thinking level the form holds when
 * the picked model accepts it, as apps/web's model tab does.
 */
export function optionsForPickedModel(
  model: { defaultOptions: Record<string, unknown>; optionsSchema: Record<string, unknown> },
  currentOptions: Record<string, unknown>,
): Record<string, unknown> {
  const thinkingLevel = describeModelOptionFields(model.optionsSchema).thinkingLevel
  const currentLevel = findThinkingLevelValue(currentOptions)
  return thinkingLevel && currentLevel && thinkingLevel.levels.includes(currentLevel)
    ? writeModelOption(model.defaultOptions, thinkingLevel.path, currentLevel)
    : model.defaultOptions
}

/** A copy of the options of a model with `value` at `path`. */
export function writeModelOption(
  options: Record<string, unknown>,
  path: string[],
  value: unknown,
): Record<string, unknown> {
  const [key, ...rest] = path
  if (key === undefined) return options
  const child = Object.hasOwn(options, key) ? options[key] : undefined
  return {
    ...options,
    [key]: rest.length === 0 ? value : writeModelOption(isRecord(child) ? child : {}, rest, value),
  }
}
